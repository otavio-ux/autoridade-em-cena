import { beforeEach, describe, expect, it } from 'vitest';
import { bancoDeTeste, erroDe, type BancoDeTeste } from './apoio/banco-de-teste';

/** Questionário de identidade e versões do DNA no banco. */

let t: BancoDeTeste;
let ana: string;
let bia: string;

const servidor = { papel: 'service_role' as const };
const como = (usuario: string) => ({ papel: 'authenticated' as const, usuario });

const responder = (usuario: string, codigo: string, valor: unknown) =>
  t.como(como(usuario), 'select public.salvar_resposta_de_identidade($1, $2::jsonb)', [
    codigo,
    valor === null ? null : JSON.stringify(valor),
  ]);

async function gerado(usuario: string, conteudo: Record<string, unknown> = { itens: [], mensagemCentral: 'gerada' }) {
  const [linha] = await t.como<{ versao: number }>(servidor, 'select public.salvar_dna_gerado($1, $2::jsonb, $3) as versao', [
    usuario,
    conteudo,
    'claude-sonnet-5-5',
  ]);
  return linha!.versao;
}

async function versoes(usuario: string) {
  return t.como<{ versao: number; origem: string; situacao: string }>(
    como(usuario),
    'select versao, origem, situacao from public.versoes_do_dna order by versao',
  );
}

beforeEach(async () => {
  t = await bancoDeTeste();
  ana = await t.novaPessoa('ana@exemplo.com');
  bia = await t.novaPessoa('bia@exemplo.com');
  for (const pessoa of [ana, bia]) await t.como(servidor, 'select public.garantir_acesso_de_teste($1)', [pessoa]);
});

describe('questionário de identidade', () => {
  it('salva texto e "não sei ainda", apaga com vazio e marca a etapa 2 como iniciada', async () => {
    await responder(ana, 'ID01', { texto: 'Consultora financeira de pequenas empresas.' });
    await responder(ana, 'ID07', { naoSeiAinda: true });
    await responder(ana, 'ID02', { texto: 'Rascunho' });
    await responder(ana, 'ID02', null);
    const [linha] = await t.como<{ respostas: unknown }>(como(ana), 'select respostas from public.questionarios_de_identidade');
    expect(linha?.respostas).toEqual({
      ID01: { texto: 'Consultora financeira de pequenas empresas.' },
      ID07: { naoSeiAinda: true },
    });
    const [etapa] = await t.como<{ etapa: number; concluida: boolean }>(
      como(ana),
      'select etapa, concluida_em is not null as concluida from public.etapas_da_configuracao',
    );
    expect(etapa).toEqual({ etapa: 2, concluida: false });
  });

  it('recusa código e formato inválidos', async () => {
    for (const [codigo, valor, erro] of [
      ['ID19', { texto: 'x' }, 'codigo_invalido'],
      ['D01', { texto: 'x' }, 'codigo_invalido'],
      ['ID01', { texto: '' }, 'resposta_invalida'],
      ['ID01', { texto: 'a'.repeat(4001) }, 'resposta_invalida'],
      ['ID01', { naoSeiAinda: false }, 'resposta_invalida'],
      ['ID01', { texto: 'x', extra: 1 }, 'resposta_invalida'],
      ['ID01', 'texto solto', 'resposta_invalida'],
    ] as const) {
      expect(await erroDe(() => responder(ana, codigo, valor)), `${codigo} ${JSON.stringify(valor).slice(0, 40)}`).toContain(
        erro,
      );
    }
  });
});

describe('versões do DNA', () => {
  it('geração, edição, aprovação, nova aprovação e restauração viram versões', async () => {
    expect(await gerado(ana)).toBe(1);
    const [editada] = await t.como<{ versao: number }>(como(ana), 'select public.salvar_dna_editado(1, $1::jsonb) as versao', [
      { itens: [], mensagemCentral: 'editada' },
    ]);
    expect(editada?.versao).toBe(2);
    expect(await erroDe(() => t.como(como(ana), "select public.salvar_dna_editado(1, '{}'::jsonb)"))).toContain(
      'conflito_de_versao',
    );

    await t.como(como(ana), 'select public.aprovar_dna(2)');
    const [etapa] = await t.como<{ concluida: boolean }>(
      como(ana),
      'select concluida_em is not null as concluida from public.etapas_da_configuracao where etapa = 2',
    );
    expect(etapa?.concluida).toBe(true);

    await t.como(como(ana), 'select public.aprovar_dna(1)');
    const [restaurada] = await t.como<{ versao: number }>(como(ana), 'select public.restaurar_versao_do_dna(2, 2) as versao');
    expect(restaurada?.versao).toBe(3);
    expect(await versoes(ana)).toEqual([
      { versao: 1, origem: 'ia', situacao: 'aprovado' },
      { versao: 2, origem: 'edicao', situacao: 'substituido' },
      { versao: 3, origem: 'restauracao', situacao: 'rascunho' },
    ]);
    const [conteudo] = await t.como<{ conteudo: { mensagemCentral: string } }>(
      como(ana),
      'select conteudo from public.versoes_do_dna where versao = 3',
    );
    expect(conteudo?.conteudo.mensagemCentral).toBe('editada');
  });

  it('cada pessoa só vê e só mexe no próprio DNA', async () => {
    await gerado(ana);
    expect(await versoes(bia)).toEqual([]);
    expect(await erroDe(() => t.como(como(bia), 'select public.aprovar_dna(1)'))).toContain('nao_encontrado');
    expect(await erroDe(() => t.como(como(bia), "select public.salvar_dna_editado(1, '{}'::jsonb)"))).toContain('nao_encontrado');
    for (const sql of [
      `insert into public.versoes_do_dna (usuario_id, versao, origem, conteudo) values ('${ana}', 9, 'ia', '{}'::jsonb)`,
      `update public.versoes_do_dna set situacao = 'aprovado', aprovado_em = now()`,
      `select public.salvar_dna_gerado('${ana}', '{}'::jsonb, 'x')`,
    ]) {
      expect(await erroDe(() => t.como(como(ana), sql)), sql).toContain('permission denied');
    }
    expect(await erroDe(() => t.como({ papel: 'anon' }, 'select * from public.versoes_do_dna'))).toContain('permission denied');
  });

  it('a cópia dos dados inclui o questionário, o DNA e o uso da IA', async () => {
    await responder(ana, 'ID01', { texto: 'Professora.' });
    await gerado(ana);
    const [linha] = await t.como<{ dados: Record<string, unknown> }>(como(ana), 'select public.exportar_meus_dados() as dados');
    expect(linha?.dados.questionario_de_identidade).toMatchObject({ respostas: { ID01: { texto: 'Professora.' } } });
    expect(linha?.dados.dna).toHaveLength(1);
    expect(linha?.dados.uso_de_ia).toEqual([]);
  });
});
