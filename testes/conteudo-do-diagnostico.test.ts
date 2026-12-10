import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Conteudo, SituacaoDoConteudo } from '@/src/nucleo/conteudo';
import { assinatura, montarConteudoDoDiagnostico } from '@/src/nucleo/conteudo-do-diagnostico';
import { conjuntoMudou, lerRespostas, montarResultado, prioridadesDoPlano, RESULTADO_SALVO } from '@/src/nucleo/diagnostico';
import { CODIGOS_DOS_ITENS } from '@/src/nucleo/indice';

const DOCUMENTO = JSON.parse(
  readFileSync(join(import.meta.dirname, '..', 'supabase', 'conteudo', 'documento-mestre-v1.json'), 'utf8'),
) as { itens: Omit<Conteudo, 'id' | 'situacao' | 'versao' | 'aprovadoEm' | 'atualizadoEm' | 'fonte'>[] };

function conteudos(situacao: SituacaoDoConteudo = 'aguardando_aprovacao'): Conteudo[] {
  return DOCUMENTO.itens
    .filter((item) => item.secao === 'diagnostico' || item.secao === 'indice')
    .map((item, indice) => ({
      ...structuredClone(item),
      id: `id-${indice}`,
      situacao,
      versao: 1,
      aprovadoEm: situacao === 'aprovado' ? '2026-12-11T10:00:00Z' : null,
      atualizadoEm: '2026-12-11T10:00:00Z',
      fonte: null,
    }));
}

describe('conteúdo do diagnóstico', () => {
  it('lê do Documento-Mestre as 17 perguntas, os 25 itens, a escala, as faixas e os sinais', () => {
    const conteudo = montarConteudoDoDiagnostico(conteudos());
    expect(conteudo.disponivel).toBe(true);
    expect(conteudo.emAprovacao).toBe(true);
    expect(conteudo.perguntas.map((pergunta) => pergunta.codigo)).toEqual(
      Array.from({ length: 17 }, (_, indice) => `D${String(indice + 1).padStart(2, '0')}`),
    );
    expect(conteudo.itens.map((item) => item.codigo)).toEqual(CODIGOS_DOS_ITENS);
    expect(conteudo.escala?.niveis.map((nivel) => nivel.valor)).toEqual([1, 2, 3, 4, 5]);
    expect(conteudo.faixas.map((faixa) => [faixa.de, faixa.ate])).toEqual([
      [0, 39],
      [40, 59],
      [60, 79],
      [80, 100],
    ]);
    expect(Object.keys(conteudo.sinais)).toHaveLength(5);
    expect(conteudo.perguntas.find((pergunta) => pergunta.codigo === 'D17')?.opcional).toBe(true);
    expect(conteudo.perguntas.find((pergunta) => pergunta.codigo === 'D03')).toMatchObject({ tipo: 'multipla' });
    expect(Object.keys(conteudo.assinaturas)).toEqual(expect.arrayContaining([...CODIGOS_DOS_ITENS, 'escala', 'faixas', 'D01']));
  });

  it('tudo aprovado: sem aviso de aprovação', () => {
    expect(montarConteudoDoDiagnostico(conteudos('aprovado')).emAprovacao).toBe(false);
  });

  it('sem um dos 25 itens (ainda não aprovado, para um cliente), o diagnóstico não abre', () => {
    const semUm = conteudos('aprovado').filter((item) => item.chave !== 'P3');
    expect(montarConteudoDoDiagnostico(semUm).disponivel).toBe(false);
    expect(montarConteudoDoDiagnostico([]).disponivel).toBe(false);
  });

  it('faixas que não cobrem de 0 a 100 não valem', () => {
    const lista = conteudos('aprovado');
    const faixas = lista.find((item) => item.chave === 'faixas')!;
    (faixas.dados.faixas as { de: number }[])[1]!.de = 45;
    expect(montarConteudoDoDiagnostico(lista).disponivel).toBe(false);
  });

  it('a assinatura muda com o texto, não com a aprovação', () => {
    const pendente = montarConteudoDoDiagnostico(conteudos()).assinaturas;
    const aprovado = montarConteudoDoDiagnostico(conteudos('aprovado')).assinaturas;
    expect(aprovado).toEqual(pendente);
    expect(assinatura({ texto: 'a' })).not.toBe(assinatura({ texto: 'b' }));
  });
});

describe('resultado guardado na conclusão', () => {
  const { faixas } = montarConteudoDoDiagnostico(conteudos());

  it('guarda índice, faixa e plano; o formato confere com o que é lido de volta', () => {
    const respostas = Object.fromEntries(CODIGOS_DOS_ITENS.map((codigo) => [codigo, codigo.startsWith('P') ? 2 : 4] as const));
    const resultado = montarResultado(respostas, faixas);
    // 4 dimensões com 75 e Performance com 25: (75 × 4 + 25) / 5 = 65
    expect(resultado).toMatchObject({ indice: 65, faixa: { nome: 'Comunicação estruturada' } });
    expect(resultado.plano?.prioridades).toEqual(['Performance', 'Identidade']);
    expect(RESULTADO_SALVO.parse(JSON.parse(JSON.stringify(resultado)))).toEqual(resultado);
    expect(prioridadesDoPlano({ resultado, prioridadesEscolhidas: null })).toEqual(['Performance', 'Identidade']);
    expect(prioridadesDoPlano({ resultado, prioridadesEscolhidas: ['Autoridade'] })).toEqual(['Autoridade']);
  });

  it('sem índice, sem faixa', () => {
    expect(montarResultado({ I1: 3 }, faixas)).toMatchObject({ indice: null, faixa: null, plano: null });
  });

  it('o conjunto de itens mudou só quando muda item pontuável, escala ou faixas', () => {
    const antes = { I1: 'aaa', escala: 'bbb', D01: 'ccc' };
    expect(conjuntoMudou(antes, { ...antes, D01: 'zzz' })).toBe(false);
    expect(conjuntoMudou(antes, { ...antes, I1: 'zzz' })).toBe(true);
    expect(conjuntoMudou(antes, { ...antes, escala: 'zzz' })).toBe(true);
  });

  it('respostas lidas do banco são conferidas de novo', () => {
    expect(lerRespostas({ I1: 4, I2: 'na', I3: 9, X1: 3, D01: '  Advogada ', D03: ['vendas', 2], D04: '' })).toEqual({
      I1: 4,
      I2: 'na',
      D01: 'Advogada',
      D03: ['vendas'],
    });
  });
});
