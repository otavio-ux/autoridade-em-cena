import { beforeEach, describe, expect, it } from 'vitest';
import { bancoDeTeste, erroDe, type BancoDeTeste } from './apoio/banco-de-teste';

/**
 * A migração roda de verdade num PostgreSQL embutido, com os mesmos papéis
 * do Supabase (anon, authenticated e service_role). Não cobre o Supabase Auth
 * em si (envio e conferência do código), que só existe no serviço real.
 */

const HASH_A = 'a'.repeat(64);
const HASH_B = 'b'.repeat(64);
const REDE_1 = '1'.repeat(64);
const REDE_2 = '2'.repeat(64);

let t: BancoDeTeste;

beforeEach(async () => {
  t = await bancoDeTeste();
});

const servidor = { papel: 'service_role' as const };
const visitante = { papel: 'anon' as const };
const pessoa = (usuario: string) => ({ papel: 'authenticated' as const, usuario });

describe('perfis', () => {
  it('nasce junto com o usuário do Supabase Auth, com o e-mail em minúsculas', async () => {
    const id = await t.novaPessoa('Ana.Souza@Exemplo.com');
    expect(await t.linhas('select email, nome, papel, termos_aceitos_em from public.perfis where id = $1', [id])).toEqual([
      { email: 'ana.souza@exemplo.com', nome: null, papel: 'cliente', termos_aceitos_em: null },
    ]);
  });

  it('acompanha a troca de e-mail no Supabase Auth', async () => {
    const id = await t.novaPessoa('ana@exemplo.com');
    await t.linhas('update auth.users set email = $1 where id = $2', ['Ana@Novo.com', id]);
    expect(await t.linhas('select email from public.perfis where id = $1', [id])).toEqual([{ email: 'ana@novo.com' }]);
  });

  it('boas-vindas grava nome e aceite dos termos só da própria pessoa', async () => {
    const ana = await t.novaPessoa('ana@exemplo.com');
    const bia = await t.novaPessoa('bia@exemplo.com');
    await t.como(pessoa(ana), "select public.registrar_boas_vindas('  Ana   Souza ', 'rascunho-1')");
    const [perfil] = await t.linhas<{ nome: string; termos_versao: string; aceito: boolean }>(
      'select nome, termos_versao, termos_aceitos_em is not null as aceito from public.perfis where id = $1',
      [ana],
    );
    expect(perfil).toEqual({ nome: 'Ana Souza', termos_versao: 'rascunho-1', aceito: true });
    expect(await t.linhas('select nome from public.perfis where id = $1', [bia])).toEqual([{ nome: null }]);
  });

  it('recusa nome vazio, nome longo e visitante sem sessão', async () => {
    const ana = await t.novaPessoa('ana@exemplo.com');
    expect(await erroDe(() => t.como(pessoa(ana), "select public.registrar_boas_vindas('   ', 'rascunho-1')"))).toContain(
      'nome_invalido',
    );
    expect(await erroDe(() => t.como(pessoa(ana), 'select public.atualizar_meu_nome($1)', ['x'.repeat(61)]))).toContain(
      'nome_invalido',
    );
    expect(await erroDe(() => t.como(visitante, "select public.registrar_boas_vindas('Ana', 'rascunho-1')"))).toContain(
      'permission denied',
    );
  });

  it('atualiza o próprio nome', async () => {
    const ana = await t.novaPessoa('ana@exemplo.com');
    await t.como(pessoa(ana), "select public.atualizar_meu_nome('Ana Clara')");
    expect(await t.linhas('select nome from public.perfis where id = $1', [ana])).toEqual([{ nome: 'Ana Clara' }]);
  });
});

describe('segurança por linha', () => {
  it('cada pessoa lê só as próprias linhas', async () => {
    const ana = await t.novaPessoa('ana@exemplo.com');
    const bia = await t.novaPessoa('bia@exemplo.com');
    await t.como(servidor, 'select public.garantir_acesso_de_teste($1)', [ana]);
    await t.como(servidor, 'select public.garantir_acesso_de_teste($1)', [bia]);
    await t.linhas("insert into public.etapas_da_configuracao (usuario_id, etapa) values ($1, 1), ($2, 1)", [ana, bia]);
    await t.linhas(
      "insert into public.compras (usuario_id, email, valor_em_centavos, situacao) values ($1, 'ana@exemplo.com', 39700, 'aprovada'), ($2, 'bia@exemplo.com', 39700, 'aprovada')",
      [ana, bia],
    );
    for (const tabela of ['perfis', 'acessos', 'compras', 'etapas_da_configuracao']) {
      const coluna = tabela === 'perfis' ? 'id' : 'usuario_id';
      const vistas = await t.como<{ dona: string }>(pessoa(ana), `select ${coluna} as dona from public.${tabela}`);
      expect(vistas.map((linha) => linha.dona), tabela).toEqual([ana]);
    }
  });

  it('visitante sem sessão não lê nenhuma tabela', async () => {
    for (const tabela of ['perfis', 'acessos', 'compras', 'etapas_da_configuracao', 'configuracao', 'pedidos_de_codigo']) {
      expect(await erroDe(() => t.como(visitante, `select * from public.${tabela}`)), tabela).toContain('permission denied');
    }
  });

  it('a pessoa logada não lê a configuração nem os pedidos de código', async () => {
    const ana = await t.novaPessoa('ana@exemplo.com');
    for (const tabela of ['configuracao', 'pedidos_de_codigo']) {
      expect(await erroDe(() => t.como(pessoa(ana), `select * from public.${tabela}`)), tabela).toContain('permission denied');
    }
  });

  it('a pessoa logada não escreve direto em nenhuma tabela', async () => {
    const ana = await t.novaPessoa('ana@exemplo.com');
    const tentativas = [
      "update public.perfis set papel = 'administradora'",
      "update public.perfis set nome = 'Outra'",
      `insert into public.acessos (usuario_id, origem, fim) values ('${ana}', 'teste', now() + interval '10 years')`,
      "update public.acessos set fim = now() + interval '10 years'",
      `insert into public.etapas_da_configuracao (usuario_id, etapa, concluida_em) values ('${ana}', 1, now())`,
      `insert into public.compras (usuario_id, email, valor_em_centavos, situacao) values ('${ana}', 'ana@exemplo.com', 0, 'aprovada')`,
      'delete from public.perfis',
    ];
    for (const sql of tentativas) {
      expect(await erroDe(() => t.como(pessoa(ana), sql)), sql).toContain('permission denied');
    }
  });

  it('as funções do servidor não abrem para a pessoa logada nem para visitantes', async () => {
    const ana = await t.novaPessoa('ana@exemplo.com');
    const chamadas = [
      `select public.garantir_acesso_de_teste('${ana}')`,
      "select public.acesso_para_login('ana@exemplo.com')",
      `select public.registrar_pedido_de_codigo('${HASH_A}', '${REDE_1}', 5, 20, 60, 30)`,
      `select public.registrar_tentativa_de_codigo('${HASH_A}', 5, 15)`,
      `select public.marcar_codigo_como_usado('${HASH_A}')`,
    ];
    for (const sql of chamadas) {
      expect(await erroDe(() => t.como(pessoa(ana), sql)), sql).toContain('permission denied');
      expect(await erroDe(() => t.como(visitante, sql)), sql).toContain('permission denied');
    }
  });
});

describe('acesso', () => {
  it('acesso de teste: cria um só, ativo por 12 meses', async () => {
    const ana = await t.novaPessoa('ana@exemplo.com');
    await t.como(servidor, 'select public.garantir_acesso_de_teste($1)', [ana]);
    await t.como(servidor, 'select public.garantir_acesso_de_teste($1)', [ana]);
    const acessos = await t.linhas<{ origem: string; meses: number }>(
      "select origem, (extract(year from age(fim, inicio)) * 12 + extract(month from age(fim, inicio)))::int as meses from public.acessos where usuario_id = $1",
      [ana],
    );
    expect(acessos).toEqual([{ origem: 'teste', meses: 12 }]);
    const [situacao] = await t.como<{ r: unknown }>(servidor, "select public.acesso_para_login(' ANA@exemplo.com ') as r");
    expect(situacao?.r).toEqual({ usuario_id: ana, acesso_ativo: true });
  });

  it('sem acesso ativo, o login sabe que a pessoa existe mas está sem acesso', async () => {
    const ana = await t.novaPessoa('ana@exemplo.com');
    const [antes] = await t.como<{ r: unknown }>(servidor, "select public.acesso_para_login('ana@exemplo.com') as r");
    expect(antes?.r).toEqual({ usuario_id: ana, acesso_ativo: false });
    const [ninguem] = await t.como<{ r: unknown }>(servidor, "select public.acesso_para_login('ninguem@exemplo.com') as r");
    expect(ninguem?.r).toBeNull();
  });

  it('acesso vencido ou encerrado não vale, e o teste ganha um novo período', async () => {
    const ana = await t.novaPessoa('ana@exemplo.com');
    await t.linhas(
      "insert into public.acessos (usuario_id, origem, inicio, fim) values ($1, 'teste', now() - interval '13 months', now() - interval '1 month')",
      [ana],
    );
    const [vencido] = await t.como<{ r: { acesso_ativo: boolean } }>(servidor, "select public.acesso_para_login('ana@exemplo.com') as r");
    expect(vencido?.r.acesso_ativo).toBe(false);
    await t.como(servidor, 'select public.garantir_acesso_de_teste($1)', [ana]);
    const [renovado] = await t.como<{ r: { acesso_ativo: boolean } }>(servidor, "select public.acesso_para_login('ana@exemplo.com') as r");
    expect(renovado?.r.acesso_ativo).toBe(true);
    await t.linhas('update public.acessos set encerrado_em = now() where usuario_id = $1', [ana]);
    const [encerrado] = await t.como<{ r: { acesso_ativo: boolean } }>(servidor, "select public.acesso_para_login('ana@exemplo.com') as r");
    expect(encerrado?.r.acesso_ativo).toBe(false);
  });
});

describe('pedidos de código', () => {
  const pedir = async (email = HASH_A, rede = REDE_1) => {
    const [linha] = await t.como<{ r: { permitido: boolean; motivo: string | null; esperar_segundos: number } }>(
      servidor,
      'select public.registrar_pedido_de_codigo($1, $2, 3, 5, 60, 30) as r',
      [email, rede],
    );
    return linha!.r;
  };
  const envelhecer = (segundos: number) =>
    t.linhas(`update public.pedidos_de_codigo set criado_em = criado_em - interval '${segundos} seconds'`);

  it('espera 30 segundos entre dois pedidos do mesmo e-mail', async () => {
    expect(await pedir()).toEqual({ permitido: true, motivo: null, esperar_segundos: 0 });
    const segundo = await pedir();
    expect(segundo.permitido).toBe(false);
    expect(segundo.motivo).toBe('recente');
    expect(segundo.esperar_segundos).toBeGreaterThan(25);
    await envelhecer(31);
    expect((await pedir()).permitido).toBe(true);
  });

  it('limita pedidos por e-mail e por rede dentro de uma hora', async () => {
    for (let vez = 0; vez < 3; vez += 1) {
      expect((await pedir()).permitido).toBe(true);
      await envelhecer(31);
    }
    const quarto = await pedir();
    expect(quarto).toMatchObject({ permitido: false, motivo: 'limite' });
    expect(quarto.esperar_segundos).toBeGreaterThan(3000);
    // Outro e-mail na mesma rede ainda passa até o limite da rede (5).
    expect((await pedir(HASH_B)).permitido).toBe(true);
    await envelhecer(31);
    expect((await pedir(HASH_B)).permitido).toBe(true);
    await envelhecer(31);
    expect(await pedir(HASH_B, REDE_1)).toMatchObject({ permitido: false, motivo: 'limite' });
    expect((await pedir(HASH_B, REDE_2)).permitido).toBe(true);
  });

  it('apaga pedidos com mais de um dia', async () => {
    await pedir();
    await envelhecer(2 * 24 * 3600);
    await pedir(HASH_B);
    expect(await t.linhas('select email_hash from public.pedidos_de_codigo')).toEqual([{ email_hash: HASH_B }]);
  });

  it('conta tentativas só do último código, dentro da validade', async () => {
    const tentar = async () => {
      const [linha] = await t.como<{ r: { permitido: boolean; motivo: string | null } }>(
        servidor,
        'select public.registrar_tentativa_de_codigo($1, 3, 15) as r',
        [HASH_A],
      );
      return linha!.r;
    };
    expect(await tentar()).toEqual({ permitido: false, motivo: 'vencido' });
    await pedir();
    for (let vez = 0; vez < 3; vez += 1) expect(await tentar()).toEqual({ permitido: true, motivo: null });
    expect(await tentar()).toEqual({ permitido: false, motivo: 'tentativas' });
    await envelhecer(31);
    await pedir();
    expect(await tentar()).toEqual({ permitido: true, motivo: null });
    await t.como(servidor, 'select public.marcar_codigo_como_usado($1)', [HASH_A]);
    expect(await tentar()).toEqual({ permitido: false, motivo: 'vencido' });
    await envelhecer(31);
    await pedir();
    await envelhecer(16 * 60);
    expect(await tentar()).toEqual({ permitido: false, motivo: 'vencido' });
  });
});

describe('exportação e exclusão', () => {
  it('exporta só os dados da própria pessoa', async () => {
    const ana = await t.novaPessoa('ana@exemplo.com');
    const bia = await t.novaPessoa('bia@exemplo.com');
    await t.como(servidor, 'select public.garantir_acesso_de_teste($1)', [ana]);
    await t.como(servidor, 'select public.garantir_acesso_de_teste($1)', [bia]);
    await t.como(pessoa(ana), "select public.registrar_boas_vindas('Ana', 'rascunho-1')");
    const [linha] = await t.como<{ r: Record<string, unknown> }>(pessoa(ana), 'select public.exportar_meus_dados() as r');
    const dados = linha!.r as { perfil: { email: string; nome: string }; acessos: { usuario_id: string }[]; compras: unknown[] };
    expect(dados.perfil).toMatchObject({ email: 'ana@exemplo.com', nome: 'Ana' });
    expect(dados.acessos.map((acesso) => acesso.usuario_id)).toEqual([ana]);
    expect(dados.compras).toEqual([]);
  });

  it('excluir a pessoa apaga perfil, acessos e progresso, e guarda a compra sem ligação', async () => {
    const ana = await t.novaPessoa('ana@exemplo.com');
    await t.como(servidor, 'select public.garantir_acesso_de_teste($1)', [ana]);
    await t.linhas('insert into public.etapas_da_configuracao (usuario_id, etapa) values ($1, 1)', [ana]);
    await t.linhas(
      "insert into public.compras (usuario_id, email, valor_em_centavos, situacao) values ($1, 'ana@exemplo.com', 39700, 'aprovada')",
      [ana],
    );
    await t.linhas('delete from auth.users where id = $1', [ana]);
    for (const tabela of ['perfis', 'acessos', 'etapas_da_configuracao']) {
      expect(await t.linhas(`select * from public.${tabela}`), tabela).toEqual([]);
    }
    expect(await t.linhas('select usuario_id, email from public.compras')).toEqual([{ usuario_id: null, email: 'ana@exemplo.com' }]);
  });
});
