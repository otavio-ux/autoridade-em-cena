import { beforeEach, describe, expect, it } from 'vitest';
import { bancoDeTeste, erroDe, type BancoDeTeste } from './apoio/banco-de-teste';

/** Limites e registro do uso da IA no banco. */

let t: BancoDeTeste;
let ana: string;
let semAcesso: string;
let equipe: string;

const servidor = { papel: 'service_role' as const };
const como = (usuario: string) => ({ papel: 'authenticated' as const, usuario });

async function reservar(usuario: string, tarefa = 'interpretacao_do_diagnostico', etapa = 1) {
  const [linha] = await t.como<{ id: string }>(servidor, 'select public.reservar_geracao($1, $2, $3::smallint) as id', [
    usuario,
    tarefa,
    etapa,
  ]);
  return linha!.id;
}

async function finalizar(id: string, situacao: 'concluida' | 'falhou', custo = 0.05, erro: string | null = null) {
  await t.como(servidor, 'select public.finalizar_geracao($1, $2, $3, $4::jsonb, $5, $6, $7)', [
    id,
    situacao,
    'claude-sonnet-5-5',
    { entrada: 3000, saida: 1500, cacheEscrita: 0, cacheLeitura: 2000 },
    custo,
    1,
    erro,
  ]);
}

beforeEach(async () => {
  t = await bancoDeTeste();
  ana = await t.novaPessoa('ana@exemplo.com');
  semAcesso = await t.novaPessoa('sem@exemplo.com');
  equipe = await t.novaPessoa('equipe@exemplo.com');
  for (const pessoa of [ana, equipe]) await t.como(servidor, 'select public.garantir_acesso_de_teste($1)', [pessoa]);
  await t.como(servidor, "select public.sincronizar_papeis(array[]::text[], array['equipe@exemplo.com'])");
});

describe('uso da IA', () => {
  it('reserva só para quem tem acesso ativo', async () => {
    expect(await erroDe(() => reservar(semAcesso))).toContain('sem_acesso');
  });

  it('uma geração por vez: a segunda espera a primeira terminar', async () => {
    const id = await reservar(ana);
    expect(await erroDe(() => reservar(ana))).toContain('em_andamento');
    await finalizar(id, 'concluida');
    expect(await reservar(ana)).not.toBe(id);
  });

  it('uma geração parada há mais de 10 minutos é dada como abandonada', async () => {
    const id = await reservar(ana);
    await t.linhas("update public.geracoes_de_ia set iniciada_em = now() - interval '11 minutes' where id = $1", [id]);
    await reservar(ana);
    const [linha] = await t.linhas<{ situacao: string; erro: string }>(
      'select situacao, erro from public.geracoes_de_ia where id = $1',
      [id],
    );
    expect(linha).toEqual({ situacao: 'falhou', erro: 'abandonada' });
  });

  it('três gerações concluídas por etapa; falhas não contam; outras etapas têm o próprio limite', async () => {
    await finalizar(await reservar(ana), 'falhou', 0.01, 'saida_invalida');
    for (let vez = 0; vez < 3; vez += 1) await finalizar(await reservar(ana), 'concluida');
    expect(await erroDe(() => reservar(ana))).toContain('limite_atingido');
    expect(await reservar(ana, 'dna', 2)).toBeTruthy();
    const [uso] = await t.como<{ uso: { usadas: number; limite: number } }>(
      como(ana),
      'select public.minhas_geracoes(1::smallint) as uso',
    );
    expect(uso?.uso).toEqual({ usadas: 3, limite: 3 });
  });

  it('para quando o orçamento do mês acaba, para todo mundo', async () => {
    await t.linhas('update public.configuracao set orcamento_mensal_de_ia_usd = 0.10');
    await finalizar(await reservar(ana), 'concluida', 0.06);
    await finalizar(await reservar(equipe), 'concluida', 0.05);
    expect(await erroDe(() => reservar(ana, 'dna', 2))).toContain('orcamento_esgotado');
  });

  it('registra tokens, custo e erro; não finaliza duas vezes', async () => {
    const id = await reservar(ana);
    await finalizar(id, 'falhou', 0.02, 'falha_do_provedor');
    const [linha] = await t.linhas(
      'select situacao, tokens_de_entrada, tokens_de_saida, tokens_de_cache_leitura, custo_usd, erro from public.geracoes_de_ia where id = $1',
      [id],
    );
    expect(linha).toEqual({
      situacao: 'falhou',
      tokens_de_entrada: 3000,
      tokens_de_saida: 1500,
      tokens_de_cache_leitura: 2000,
      custo_usd: '0.020000',
      erro: 'falha_do_provedor',
    });
    expect(await erroDe(() => finalizar(id, 'concluida'))).toContain('nao_encontrado');
  });

  it('a pessoa não reserva, não finaliza e não grava interpretação por conta própria; lê só o próprio uso', async () => {
    for (const sql of [
      `select public.reservar_geracao('${ana}', 'dna', 2::smallint)`,
      `select public.salvar_interpretacao_do_diagnostico('${ana}', '${ana}', '{}'::jsonb)`,
      `insert into public.geracoes_de_ia (usuario_id, tarefa, etapa) values ('${ana}', 'dna', 2)`,
    ]) {
      expect(await erroDe(() => t.como(como(ana), sql)), sql).toContain('permission denied');
    }
    await finalizar(await reservar(equipe), 'concluida');
    const [linha] = await t.como<{ n: number }>(como(ana), 'select count(*)::int as n from public.geracoes_de_ia');
    expect(linha?.n).toBe(0);
  });

  it('a equipe vê o uso do mês; clientes não', async () => {
    await finalizar(await reservar(ana), 'concluida', 0.04);
    const [linha] = await t.como<{ uso: Record<string, unknown> }>(como(equipe), 'select public.uso_de_ia_do_mes() as uso');
    expect(linha?.uso).toMatchObject({
      concluidas: 1,
      falhas: 0,
      pessoas: 1,
      custo_usd: 0.04,
      orcamento_usd: 30,
      limite_por_etapa: 3,
    });
    expect(await erroDe(() => t.como(como(ana), 'select public.uso_de_ia_do_mes()'))).toContain('sem_permissao');
  });

  it('a interpretação vai só para um diagnóstico concluído da própria pessoa', async () => {
    const [linha] = await t.como<{ id: string }>(como(ana), 'select public.iniciar_diagnostico($1::jsonb) as id', [{}]);
    const id = linha!.id;
    const gravar = (usuario: string) =>
      t.como(servidor, 'select public.salvar_interpretacao_do_diagnostico($1, $2, $3::jsonb)', [
        usuario,
        id,
        { leitura: 'texto' },
      ]);
    expect(await erroDe(() => gravar(ana))).toContain('nao_encontrado');
    await t.como(como(ana), 'select public.concluir_diagnostico($1, $2::jsonb)', [id, { indice: 50 }]);
    expect(await erroDe(() => gravar(equipe))).toContain('nao_encontrado');
    await gravar(ana);
    const [diagnostico] = await t.como<{ interpretacao: unknown }>(como(ana), 'select interpretacao from public.diagnosticos');
    expect(diagnostico?.interpretacao).toEqual({ leitura: 'texto' });
  });
});
