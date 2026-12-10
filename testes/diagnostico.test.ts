import { beforeEach, describe, expect, it } from 'vitest';
import { bancoDeTeste, erroDe, type BancoDeTeste } from './apoio/banco-de-teste';

/** Diagnóstico no banco: respostas salvas uma a uma, conclusão, reaplicação e permissões. */

let t: BancoDeTeste;
let ana: string;
let bia: string;
let semAcesso: string;

const como = (usuario: string) => ({ papel: 'authenticated' as const, usuario });

async function iniciar(usuario: string, conteudo: Record<string, number> = { I1: 1 }) {
  const [linha] = await t.como<{ id: string }>(como(usuario), 'select public.iniciar_diagnostico($1::jsonb) as id', [conteudo]);
  return linha!.id;
}

const salvar = (usuario: string, id: string, codigo: string, valor: unknown) =>
  t.como(como(usuario), 'select public.salvar_resposta_do_diagnostico($1, $2, $3::jsonb)', [
    id,
    codigo,
    valor === undefined ? null : JSON.stringify(valor),
  ]);

beforeEach(async () => {
  t = await bancoDeTeste();
  ana = await t.novaPessoa('ana@exemplo.com');
  bia = await t.novaPessoa('bia@exemplo.com');
  semAcesso = await t.novaPessoa('sem@exemplo.com');
  for (const pessoa of [ana, bia])
    await t.como({ papel: 'service_role' }, 'select public.garantir_acesso_de_teste($1)', [pessoa]);
});

describe('diagnóstico no banco', () => {
  it('começar exige acesso ativo; começar de novo devolve o mesmo diagnóstico e marca a etapa 1', async () => {
    expect(await erroDe(() => iniciar(semAcesso))).toContain('sem_acesso');
    const primeiro = await iniciar(ana);
    expect(await iniciar(ana)).toBe(primeiro);
    const etapas = await t.como<{ etapa: number; concluida: boolean }>(
      como(ana),
      'select etapa, concluida_em is not null as concluida from public.etapas_da_configuracao',
    );
    expect(etapas).toEqual([{ etapa: 1, concluida: false }]);
  });

  it('salva cada resposta, aceita "não se aplica" e apaga com vazio', async () => {
    const id = await iniciar(ana);
    await salvar(ana, id, 'I1', 4);
    await salvar(ana, id, 'I2', 'na');
    await salvar(ana, id, 'D01', 'Consultoria financeira para pequenas empresas');
    await salvar(ana, id, 'D03', ['vendas', 'reunião']);
    await salvar(ana, id, 'I1', 5);
    await salvar(ana, id, 'D01', undefined);
    const [linha] = await t.como<{ respostas: Record<string, unknown> }>(como(ana), 'select respostas from public.diagnosticos');
    expect(linha?.respostas).toEqual({ I1: 5, I2: 'na', D03: ['vendas', 'reunião'] });
  });

  it('recusa código e resposta fora do formato', async () => {
    const id = await iniciar(ana);
    const recusas: [string, unknown, string][] = [
      ['X1', 3, 'codigo_invalido'],
      ['I6', 3, 'codigo_invalido'],
      ['D18', 'texto', 'codigo_invalido'],
      ['I1', 6, 'resposta_invalida'],
      ['I1', 0, 'resposta_invalida'],
      ['I1', 2.5, 'resposta_invalida'],
      ['I1', 'talvez', 'resposta_invalida'],
      ['D01', 'a'.repeat(3001), 'resposta_invalida'],
      ['D03', [1, 2], 'resposta_invalida'],
      ['D03', Array.from({ length: 21 }, (_, indice) => `opção ${indice}`), 'resposta_invalida'],
      ['D01', { texto: 'objeto' }, 'resposta_invalida'],
    ];
    for (const [codigo, valor, erro] of recusas) {
      expect(await erroDe(() => salvar(ana, id, codigo, valor)), `${codigo} ${JSON.stringify(valor).slice(0, 30)}`).toContain(
        erro,
      );
    }
  });

  it('cada pessoa só lê e só responde o próprio diagnóstico', async () => {
    const id = await iniciar(ana);
    await salvar(ana, id, 'I1', 3);
    expect(await erroDe(() => salvar(bia, id, 'I1', 1))).toContain('nao_encontrado');
    const [linha] = await t.como<{ n: number }>(como(bia), 'select count(*)::int as n from public.diagnosticos');
    expect(linha?.n).toBe(0);
    expect(await erroDe(() => t.como({ papel: 'anon' }, 'select * from public.diagnosticos'))).toContain('permission denied');
  });

  it('ninguém escreve direto na tabela', async () => {
    const id = await iniciar(ana);
    for (const sql of [
      `update public.diagnosticos set resultado = '{"indice": 100}'::jsonb, concluido_em = now() where id = '${id}'`,
      `insert into public.diagnosticos (usuario_id) values ('${ana}')`,
      `delete from public.diagnosticos`,
    ]) {
      expect(await erroDe(() => t.como(como(ana), sql)), sql).toContain('permission denied');
    }
  });

  it('concluir guarda o resultado, fecha as respostas e conclui a etapa 1; depois, um diagnóstico novo pode começar', async () => {
    const id = await iniciar(ana);
    await salvar(ana, id, 'I1', 3);
    await t.como(como(ana), 'select public.concluir_diagnostico($1, $2::jsonb)', [id, { indice: 50, versao: 1 }]);
    expect(await erroDe(() => salvar(ana, id, 'I1', 5))).toContain('nao_encontrado');
    const [etapa] = await t.como<{ concluida: boolean }>(
      como(ana),
      'select concluida_em is not null as concluida from public.etapas_da_configuracao where etapa = 1',
    );
    expect(etapa?.concluida).toBe(true);

    const reaplicacao = await iniciar(ana);
    expect(reaplicacao).not.toBe(id);
    const linhas = await t.como<{ concluido: boolean }>(
      como(ana),
      'select concluido_em is not null as concluido from public.diagnosticos order by iniciado_em, concluido_em nulls last',
    );
    expect(linhas.map((linha) => linha.concluido).sort()).toEqual([false, true]);
  });

  it('na reaplicação, o contexto da aplicação anterior vem preenchido e os itens pontuáveis começam vazios', async () => {
    const id = await iniciar(ana);
    await salvar(ana, id, 'D01', 'Advogada');
    await salvar(ana, id, 'D03', ['entrevista']);
    await salvar(ana, id, 'I1', 4);
    await t.como(como(ana), 'select public.concluir_diagnostico($1, $2::jsonb)', [id, { indice: null }]);
    const reaplicacao = await iniciar(ana);
    const [linha] = await t.como<{ respostas: Record<string, unknown> }>(
      como(ana),
      'select respostas from public.diagnosticos where id = $1',
      [reaplicacao],
    );
    expect(linha?.respostas).toEqual({ D01: 'Advogada', D03: ['entrevista'] });
  });

  it('ajuste manual do plano: só em diagnóstico concluído, com 1 ou 2 dimensões válidas e diferentes', async () => {
    const id = await iniciar(ana);
    const escolher = (prioridades: string[] | null) =>
      t.como(como(ana), 'select public.escolher_prioridades_do_diagnostico($1, $2::text[])', [id, prioridades]);
    expect(await erroDe(() => escolher(['Performance']))).toContain('nao_encontrado');
    await t.como(como(ana), 'select public.concluir_diagnostico($1, $2::jsonb)', [id, { indice: null }]);
    for (const invalida of [['Carisma'], ['Performance', 'Performance'], ['Identidade', 'Narrativa', 'Performance'], []]) {
      expect(await erroDe(() => escolher(invalida)), JSON.stringify(invalida)).toContain('prioridades_invalidas');
    }
    await escolher(['Influência', 'Narrativa']);
    const [linha] = await t.como<{ prioridades_escolhidas: string[] }>(
      como(ana),
      'select prioridades_escolhidas from public.diagnosticos',
    );
    expect(linha?.prioridades_escolhidas).toEqual(['Influência', 'Narrativa']);
    await escolher(null);
  });

  it('a cópia dos dados (LGPD) inclui os diagnósticos', async () => {
    const id = await iniciar(ana);
    await salvar(ana, id, 'D01', 'Professora');
    const [linha] = await t.como<{ dados: { diagnosticos: { respostas: Record<string, unknown> }[] } }>(
      como(ana),
      'select public.exportar_meus_dados() as dados',
    );
    expect(linha?.dados.diagnosticos).toHaveLength(1);
    expect(linha?.dados.diagnosticos[0]?.respostas).toEqual({ D01: 'Professora' });
  });
});
