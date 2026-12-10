import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { bancoDeTeste, erroDe, type BancoDeTeste } from './apoio/banco-de-teste';

/**
 * Conteúdo da Aliny (Documento-Mestre) e painel de aprovação, num PostgreSQL
 * de verdade com os papéis do Supabase. A carga inicial é a mesma que vai
 * para produção.
 */

let t: BancoDeTeste;
let autora: string;
let equipe: string;
let cliente: string;
let testadora: string;

const servidor = { papel: 'service_role' as const };
const como = (usuario: string) => ({ papel: 'authenticated' as const, usuario });

async function prepararPessoas() {
  autora = await t.novaPessoa('autora@exemplo.com');
  equipe = await t.novaPessoa('equipe@exemplo.com');
  cliente = await t.novaPessoa('cliente@exemplo.com');
  testadora = await t.novaPessoa('teste@exemplo.com');
  await t.como(servidor, "select public.sincronizar_papeis(array['autora@exemplo.com'], array['equipe@exemplo.com'])");
  // Cliente com acesso de compra; testadora com acesso de teste.
  await t.linhas(
    "insert into public.compras (id, usuario_id, email, valor_em_centavos, situacao) values ('00000000-0000-4000-8000-0000000000c1', $1, 'cliente@exemplo.com', 39700, 'aprovada')",
    [cliente],
  );
  await t.linhas(
    "insert into public.acessos (usuario_id, origem, compra_id, fim) values ($1, 'compra', '00000000-0000-4000-8000-0000000000c1', now() + interval '12 months')",
    [cliente],
  );
  await t.como(servidor, 'select public.garantir_acesso_de_teste($1)', [testadora]);
}

describe('carga do Documento-Mestre', () => {
  beforeAll(async () => {
    t = await bancoDeTeste();
  });

  it('carrega os 198 itens, todos aguardando aprovação, com a importação no histórico', async () => {
    const [linha] = await t.linhas<{ total: number; aguardando: number; historico: number }>(
      `select count(*)::int as total,
              count(*) filter (where situacao = 'aguardando_aprovacao')::int as aguardando,
              (select count(*)::int from public.versoes_de_conteudo where acao = 'importacao') as historico
         from public.conteudos`,
    );
    expect(linha).toEqual({ total: 198, aguardando: 198, historico: 198 });
  });

  it('tem as quantidades do documento em cada parte', async () => {
    const linhas = await t.linhas<{ tipo: string; n: number }>(
      'select tipo, count(*)::int as n from public.conteudos group by tipo order by tipo',
    );
    const contagem = Object.fromEntries(linhas.map((linha) => [linha.tipo, linha.n]));
    expect(contagem).toMatchObject({
      pergunta_contexto: 17,
      item_pontuavel: 25,
      pergunta_identidade: 18,
      dna_exemplo: 3,
      categoria_narrativa: 12,
      atividade: 10,
      ficha: 30,
      comandos: 11,
      comando_radar: 9,
      exercicio: 30,
    });
  });

  it('PALCO entra como três pilares, sem letras', async () => {
    const [linha] = await t.linhas<{ dados: { pilares: { nome: string }[] } }>(
      "select dados from public.conteudos where secao = 'palco' and chave = 'pilares'",
    );
    expect(linha?.dados.pilares.map((pilar) => pilar.nome)).toEqual(['Presença', 'Protagonismo', 'Palco']);
  });

  it('cada dimensão tem cinco itens pontuáveis', async () => {
    const linhas = await t.linhas<{ dimensao: string; n: number }>(
      "select dados->>'dimensao' as dimensao, count(*)::int as n from public.conteudos where tipo = 'item_pontuavel' group by 1 order by 1",
    );
    expect(linhas).toEqual([
      { dimensao: 'Autoridade', n: 5 },
      { dimensao: 'Identidade', n: 5 },
      { dimensao: 'Influência', n: 5 },
      { dimensao: 'Narrativa', n: 5 },
      { dimensao: 'Performance', n: 5 },
    ]);
  });
});

describe('quem vê o conteúdo', () => {
  beforeEach(async () => {
    t = await bancoDeTeste();
    await prepararPessoas();
  });

  const contar = async (usuario: string) => {
    const [linha] = await t.como<{ n: number }>(como(usuario), 'select count(*)::int as n from public.conteudos');
    return linha?.n;
  };

  it('cliente não vê o que aguarda aprovação; teste, equipe e autora veem', async () => {
    expect(await contar(cliente)).toBe(0);
    expect(await contar(testadora)).toBe(198);
    expect(await contar(equipe)).toBe(198);
    expect(await contar(autora)).toBe(198);
  });

  it('depois da aprovação, o cliente passa a ver só o aprovado', async () => {
    const ids = await t.linhas<{ id: string }>(
      "select id from public.conteudos where secao = 'diagnostico' and tipo = 'item_pontuavel'",
    );
    const [aprovados] = await t.como<{ n: number }>(como(autora), 'select public.aprovar_conteudos($1::uuid[]) as n', [
      ids.map((linha) => linha.id),
    ]);
    expect(aprovados?.n).toBe(25);
    expect(await contar(cliente)).toBe(25);
  });

  it('visitante sem sessão não lê o conteúdo', async () => {
    expect(await erroDe(() => t.como({ papel: 'anon' }, 'select * from public.conteudos'))).toContain('permission denied');
  });

  it('o histórico de versões é só da equipe e da autora', async () => {
    for (const usuario of [cliente, testadora]) {
      const [linha] = await t.como<{ n: number }>(como(usuario), 'select count(*)::int as n from public.versoes_de_conteudo');
      expect(linha?.n).toBe(0);
      const [item] = await t.linhas<{ id: string }>("select id from public.conteudos where chave = 'I1'");
      expect(await erroDe(() => t.como(como(usuario), 'select * from public.historico_de_conteudo($1)', [item!.id]))).toContain(
        'sem_permissao',
      );
    }
    const [linha] = await t.como<{ n: number }>(como(equipe), 'select count(*)::int as n from public.versoes_de_conteudo');
    expect(linha?.n).toBe(198);
  });
});

describe('painel de aprovação', () => {
  beforeEach(async () => {
    t = await bancoDeTeste();
    await prepararPessoas();
  });

  const item = async (chave: string) => {
    const [linha] = await t.linhas<{
      id: string;
      versao: number;
      situacao: string;
      titulo: string;
      dados: Record<string, unknown>;
    }>('select id, versao, situacao, titulo, dados from public.conteudos where chave = $1', [chave]);
    return linha!;
  };

  it('a equipe edita: versão nova, aguardando aprovação, com o nome de quem alterou no histórico', async () => {
    await t.linhas("update public.perfis set nome = 'Pessoa da Equipe' where email = 'equipe@exemplo.com'");
    const antes = await item('I1');
    const dados = { ...antes.dados, texto: 'Consigo explicar o valor que entrego, além do cargo.' };
    await t.como(como(equipe), 'select public.salvar_conteudo($1, $2, $3, $4::jsonb, false)', [
      antes.id,
      antes.versao,
      antes.titulo,
      dados,
    ]);
    const depois = await item('I1');
    expect(depois).toMatchObject({ versao: antes.versao + 1, situacao: 'aguardando_aprovacao', dados });
    const historico = await t.como<{ versao: number; acao: string; alterado_por: string | null }>(
      como(equipe),
      'select versao, acao, alterado_por from public.historico_de_conteudo($1)',
      [antes.id],
    );
    expect(historico).toEqual([
      { versao: antes.versao + 1, acao: 'edicao', alterado_por: 'Pessoa da Equipe' },
      { versao: antes.versao, acao: 'importacao', alterado_por: null },
    ]);
  });

  it('só a autora aprova; a equipe não aprova nem devolve', async () => {
    const alvo = await item('I5');
    for (const sql of [
      `select public.salvar_conteudo('${alvo.id}', ${alvo.versao}, 'x', '{}'::jsonb, true)`,
      `select public.aprovar_conteudos(array['${alvo.id}']::uuid[])`,
      `select public.devolver_conteudo('${alvo.id}')`,
    ]) {
      expect(await erroDe(() => t.como(como(equipe), sql)), sql).toMatch(/so_a_autora/);
    }
    expect((await item('I5')).situacao).toBe('aguardando_aprovacao');
  });

  it('restaurar uma versão antiga cria uma versão nova, aguardando aprovação', async () => {
    const original = await item('N1');
    const editado = { ...original.dados, texto: 'Texto provisório.' };
    await t.como(como(autora), 'select public.salvar_conteudo($1, $2, $3, $4::jsonb, true)', [
      original.id,
      original.versao,
      original.titulo,
      editado,
    ]);
    const aprovado = await item('N1');
    expect(aprovado).toMatchObject({ situacao: 'aprovado', dados: editado });
    await t.como(como(equipe), 'select public.restaurar_versao($1, $2, $3)', [original.id, aprovado.versao, original.versao]);
    expect(await item('N1')).toMatchObject({
      situacao: 'aguardando_aprovacao',
      dados: original.dados,
      versao: aprovado.versao + 1,
    });
  });

  it('salvar e aprovar de uma vez registra a aprovação', async () => {
    const antes = await item('LAB01');
    await t.como(como(autora), 'select public.salvar_conteudo($1, $2, $3, $4::jsonb, true)', [
      antes.id,
      antes.versao,
      antes.titulo,
      antes.dados,
    ]);
    const [linha] = await t.linhas<{ situacao: string; aprovado_por: string; aprovado: boolean }>(
      'select situacao, aprovado_por, aprovado_em is not null as aprovado from public.conteudos where id = $1',
      [antes.id],
    );
    expect(linha).toEqual({ situacao: 'aprovado', aprovado_por: autora, aprovado: true });
  });

  it('recusa salvar sobre uma versão que outra pessoa já alterou', async () => {
    const antes = await item('FICHA01');
    await t.como(como(autora), 'select public.salvar_conteudo($1, $2, $3, $4::jsonb, false)', [
      antes.id,
      antes.versao,
      antes.titulo,
      antes.dados,
    ]);
    expect(
      await erroDe(() =>
        t.como(como(autora), 'select public.salvar_conteudo($1, $2, $3, $4::jsonb, false)', [
          antes.id,
          antes.versao,
          antes.titulo,
          antes.dados,
        ]),
      ),
    ).toContain('conflito_de_versao');
  });

  it('devolver tira a aprovação e esconde do cliente', async () => {
    const antes = await item('I2');
    await t.como(como(autora), 'select public.aprovar_conteudos($1::uuid[])', [[antes.id]]);
    await t.como(como(autora), 'select public.devolver_conteudo($1)', [antes.id]);
    expect((await item('I2')).situacao).toBe('aguardando_aprovacao');
    const [linha] = await t.como<{ n: number }>(como(cliente), 'select count(*)::int as n from public.conteudos');
    expect(linha?.n).toBe(0);
  });

  it('cliente e acesso de teste não salvam, aprovam, devolvem nem restauram', async () => {
    const alvo = await item('I3');
    for (const usuario of [cliente, testadora]) {
      for (const sql of [
        `select public.salvar_conteudo('${alvo.id}', ${alvo.versao}, 'x', '{}'::jsonb, false)`,
        `select public.aprovar_conteudos(array['${alvo.id}']::uuid[])`,
        `select public.devolver_conteudo('${alvo.id}')`,
        `select public.restaurar_versao('${alvo.id}', ${alvo.versao}, 1)`,
      ]) {
        expect(await erroDe(() => t.como(como(usuario), sql)), sql).toMatch(/sem_permissao|so_a_autora/);
      }
      expect(await erroDe(() => t.como(como(usuario), "update public.conteudos set situacao = 'aprovado'"))).toContain(
        'permission denied',
      );
    }
  });

  it('as listas do servidor definem os papéis, nos dois sentidos', async () => {
    await t.como(
      servidor,
      "select public.sincronizar_papeis(array['cliente@exemplo.com'], array['autora@exemplo.com', 'cliente@exemplo.com'])",
    );
    const papeis = await t.linhas<{ email: string; papel: string }>('select email, papel from public.perfis order by email');
    expect(papeis).toEqual([
      { email: 'autora@exemplo.com', papel: 'equipe' },
      { email: 'cliente@exemplo.com', papel: 'autora' },
      { email: 'equipe@exemplo.com', papel: 'cliente' },
      { email: 'teste@exemplo.com', papel: 'cliente' },
    ]);
    expect(await erroDe(() => t.como(como(cliente), "select public.sincronizar_papeis(array['x'], array['y'])"))).toContain(
      'permission denied',
    );
  });
});
