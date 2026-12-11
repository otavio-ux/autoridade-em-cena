import { beforeEach, describe, expect, it } from 'vitest';
import { bancoDeTeste, erroDe, type BancoDeTeste } from './apoio/banco-de-teste';

/** Banco de narrativas e mapa de autoridade no banco. */

let t: BancoDeTeste;
let ana: string;
let bia: string;

const servidor = { papel: 'service_role' as const };
const como = (usuario: string) => ({ papel: 'authenticated' as const, usuario });

async function salvarNarrativa(
  usuario: string,
  extras: { id?: string | null; versao?: number; titulo?: string; campos?: unknown; situacao?: string } = {},
) {
  const [linha] = await t.como<{ id: string }>(
    como(usuario),
    'select public.salvar_narrativa($1, $2, $3, $4, $5::jsonb, $6) as id',
    [
      extras.id ?? null,
      extras.versao ?? 1,
      'NC04',
      extras.titulo ?? 'O relatório que ninguém lia',
      JSON.stringify(
        extras.campos ?? { fato: 'Relatórios longos.', decisao: 'Escolher três indicadores.', envolvidos: 'Equipe do cliente X' },
      ),
      extras.situacao ?? 'rascunho',
    ],
  );
  return linha!.id;
}

const MAPA = {
  conhecimento: [
    { texto: 'Explicar fluxo de caixa sem jargão.', demonstravel: true, fonteEPublico: 'Aulas para donos de empresa' },
  ],
  experiencia: [{ texto: 'Dez anos em escritório de contabilidade.', demonstravel: true, fonteEPublico: '' }],
  visao: [{ texto: 'Lucro não é caixa.', demonstravel: false, fonteEPublico: 'Pequenas empresas' }],
  prova: [{ texto: 'Processo de fechamento mensal documentado.', demonstravel: true, fonteEPublico: 'Com autorização' }],
};

beforeEach(async () => {
  t = await bancoDeTeste();
  ana = await t.novaPessoa('ana@exemplo.com');
  bia = await t.novaPessoa('bia@exemplo.com');
  for (const pessoa of [ana, bia]) await t.como(servidor, 'select public.garantir_acesso_de_teste($1)', [pessoa]);
});

describe('banco de narrativas', () => {
  it('cria, atualiza com controle de versão e marca a etapa 3 como iniciada', async () => {
    const id = await salvarNarrativa(ana);
    expect(await salvarNarrativa(ana, { id, versao: 1, titulo: 'Relatório que orienta decisão', situacao: 'validado' })).toBe(id);
    expect(await erroDe(() => salvarNarrativa(ana, { id, versao: 1 }))).toContain('conflito_de_versao');
    const [linha] = await t.como<{ titulo: string; versao: number; situacao: string }>(
      como(ana),
      'select titulo, versao, situacao from public.narrativas',
    );
    expect(linha).toEqual({ titulo: 'Relatório que orienta decisão', versao: 2, situacao: 'validado' });
    const [etapa] = await t.como<{ etapa: number }>(como(ana), 'select etapa from public.etapas_da_configuracao');
    expect(etapa?.etapa).toBe(3);
  });

  it('recusa campos desconhecidos, longos demais e categorias fora das 12', async () => {
    expect(await erroDe(() => salvarNarrativa(ana, { campos: { inventado: 'x' } }))).toContain('dados_invalidos');
    expect(await erroDe(() => salvarNarrativa(ana, { campos: { fato: 'a'.repeat(4001) } }))).toContain('dados_invalidos');
    expect(await erroDe(() => salvarNarrativa(ana, { campos: { fato: 3 } }))).toContain('dados_invalidos');
    expect(
      await erroDe(() => t.como(como(ana), "select public.salvar_narrativa(null, 1, 'NC13', 'x', '{}'::jsonb, 'rascunho')")),
    ).toContain('dados_invalidos');
  });

  it('cada pessoa só vê, edita e exclui as próprias narrativas', async () => {
    const id = await salvarNarrativa(ana);
    expect(await erroDe(() => salvarNarrativa(bia, { id, versao: 1 }))).toContain('nao_encontrado');
    expect(await erroDe(() => t.como(como(bia), 'select public.excluir_narrativa($1)', [id]))).toContain('nao_encontrado');
    const [linha] = await t.como<{ n: number }>(como(bia), 'select count(*)::int as n from public.narrativas');
    expect(linha?.n).toBe(0);
    await t.como(como(ana), 'select public.excluir_narrativa($1)', [id]);
    const [depois] = await t.como<{ n: number }>(como(ana), 'select count(*)::int as n from public.narrativas');
    expect(depois?.n).toBe(0);
  });

  it('história com pessoas envolvidas só é aprovada para publicação com a autorização registrada', async () => {
    const campos = { fato: 'Atendimento difícil.', envolvidos: 'Cliente da padaria' };
    expect(await erroDe(() => salvarNarrativa(ana, { campos, situacao: 'aprovado_para_publicacao' }))).toContain(
      'autorizacao_pendente',
    );
    await salvarNarrativa(ana, { campos, situacao: 'validado' });
    await salvarNarrativa(ana, {
      campos: { ...campos, limites: 'Cliente autorizou por mensagem; sem nome nem foto.' },
      situacao: 'aprovado_para_publicacao',
    });
    await salvarNarrativa(ana, { campos: { fato: 'Sem ninguém identificável.' }, situacao: 'aprovado_para_publicacao' });
  });

  it('a etapa 3 só conclui com pelo menos 3 narrativas', async () => {
    const concluir = () => t.como(como(ana), 'select public.concluir_etapa(3::smallint)');
    await salvarNarrativa(ana);
    await salvarNarrativa(ana);
    expect(await erroDe(concluir)).toContain('etapa_incompleta');
    await salvarNarrativa(ana);
    await concluir();
    const [etapa] = await t.como<{ concluida: boolean }>(
      como(ana),
      'select concluida_em is not null as concluida from public.etapas_da_configuracao where etapa = 3',
    );
    expect(etapa?.concluida).toBe(true);
  });
});

describe('mapa de autoridade', () => {
  const salvarMapa = (usuario: string, fontes: unknown, territorios: unknown) =>
    t.como(como(usuario), 'select public.salvar_mapa_de_autoridade($1::jsonb, $2::jsonb)', [
      JSON.stringify(fontes),
      JSON.stringify(territorios),
    ]);

  it('salva as quatro fontes e os territórios; a etapa 4 conclui com uma entrada em cada fonte e 3 territórios', async () => {
    const concluir = () => t.como(como(ana), 'select public.concluir_etapa(4::smallint)');
    await salvarMapa(ana, { ...MAPA, prova: [] }, ['Clareza financeira', 'Erros de gestão', 'Decisões antes de crescer']);
    expect(await erroDe(concluir)).toContain('etapa_incompleta');
    await salvarMapa(ana, MAPA, ['Clareza financeira', 'Erros de gestão']);
    expect(await erroDe(concluir)).toContain('etapa_incompleta');
    await salvarMapa(ana, MAPA, ['Clareza financeira', 'Erros de gestão', 'Decisões antes de crescer']);
    await concluir();
    const [mapa] = await t.como<{ fontes: unknown; territorios: unknown }>(
      como(ana),
      'select fontes, territorios from public.mapas_de_autoridade',
    );
    expect(mapa?.fontes).toEqual(MAPA);
  });

  it('recusa fontes e territórios fora do formato', async () => {
    for (const [fontes, territorios] of [
      [{ carisma: [] }, []],
      [{ conhecimento: [{ texto: 'x', demonstravel: 'sim', fonteEPublico: '' }] }, []],
      [{ conhecimento: [{ texto: 'x', demonstravel: true, fonteEPublico: '', extra: 1 }] }, []],
      [{ conhecimento: [{ texto: '', demonstravel: true, fonteEPublico: '' }] }, []],
      [MAPA, Array.from({ length: 7 }, (_, indice) => `território ${indice}`)],
      [MAPA, [3]],
    ] as const) {
      expect(await erroDe(() => salvarMapa(ana, fontes, territorios)), JSON.stringify(fontes).slice(0, 60)).toContain(
        'dados_invalidos',
      );
    }
  });

  it('registra as atividades da seção 7 e o plano gerado só pelo servidor', async () => {
    await t.como(como(ana), "select public.registrar_atividade_de_autoridade('AT08', true, 'Mapa feito com cinco ideias.')");
    expect(await erroDe(() => t.como(como(ana), "select public.registrar_atividade_de_autoridade('AT11', true, '')"))).toContain(
      'dados_invalidos',
    );
    expect(
      await erroDe(() => t.como(como(ana), `select public.salvar_plano_de_autoridade('${ana}', '{"semanas": []}'::jsonb)`)),
    ).toContain('permission denied');
    const editar = (versao: number, plano: unknown) =>
      t.como<{ versao: number }>(como(ana), 'select public.editar_plano_de_autoridade($1, $2::jsonb) as versao', [
        versao,
        JSON.stringify(plano),
      ]);
    expect(await erroDe(() => editar(0, { semanas: [1] }))).toContain('nao_encontrado');
    const [gerado] = await t.como<{ versao: number }>(
      servidor,
      'select public.salvar_plano_de_autoridade($1, $2::jsonb) as versao',
      [ana, { semanas: [] }],
    );
    expect(gerado?.versao).toBe(1);
    const [editado] = await editar(1, { semanas: [1] });
    expect(editado?.versao).toBe(2);
    expect(await erroDe(() => editar(1, { semanas: [2] }))).toContain('conflito_de_versao');
    expect(await erroDe(() => editar(2, [1, 2]))).toContain('dados_invalidos');
    const [mapa] = await t.como<{
      atividades: Record<string, { feita: boolean; registro: string }>;
      plano: unknown;
      plano_versao: number;
    }>(como(ana), 'select atividades, plano, plano_versao from public.mapas_de_autoridade');
    expect(mapa?.atividades.AT08).toMatchObject({ feita: true, registro: 'Mapa feito com cinco ideias.' });
    expect(mapa).toMatchObject({ plano: { semanas: [1] }, plano_versao: 2 });
    const [regerado] = await t.como<{ versao: number }>(
      servidor,
      'select public.salvar_plano_de_autoridade($1, $2::jsonb) as versao',
      [ana, { semanas: [] }],
    );
    expect(regerado?.versao).toBe(3);
    const [linha] = await t.como<{ n: number }>(como(bia), 'select count(*)::int as n from public.mapas_de_autoridade');
    expect(linha?.n).toBe(0);
  });

  it('a cópia dos dados inclui narrativas e o mapa', async () => {
    await salvarNarrativa(ana);
    await salvarMapa(ana, MAPA, []);
    const [linha] = await t.como<{ dados: Record<string, unknown> }>(como(ana), 'select public.exportar_meus_dados() as dados');
    expect(linha?.dados.narrativas).toHaveLength(1);
    expect(linha?.dados.mapa_de_autoridade).toMatchObject({ fontes: MAPA });
  });
});
