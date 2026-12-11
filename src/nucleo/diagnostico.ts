import { z } from 'zod';
import type { InterpretacaoSalva } from './interpretacao/esquema';
import {
  calcularIndice,
  CODIGOS_DOS_ITENS,
  DIMENSOES,
  ehRespostaDoItem,
  faixaDoIndice,
  limparRespostaDeContexto,
  planoDeAcao,
  type Dimensao,
  type Faixa,
  type PlanoDeAcao,
  type Respostas,
  type ResultadoDoIndice,
} from './indice';

/**
 * Uma aplicação do diagnóstico: respostas, resultado guardado na conclusão
 * e o ajuste manual do plano.
 */

export interface ResultadoSalvo extends ResultadoDoIndice {
  versaoDoCalculo: 1;
  faixa: { nome: string; de: number; ate: number } | null;
  plano: PlanoDeAcao | null;
}

export interface Diagnostico {
  id: string;
  /** Assinatura do texto de cada item usado (para comparar reaplicações). */
  conteudoUsado: Record<string, string>;
  respostas: Respostas;
  resultado: ResultadoSalvo | null;
  prioridadesEscolhidas: Dimensao[] | null;
  iniciadoEm: string;
  atualizadoEm: string;
  concluidoEm: string | null;
  /** Leitura feita pela IA, quando a pessoa pediu. */
  interpretacao: InterpretacaoSalva | null;
  interpretacaoGeradaEm: string | null;
}

/** Resultado calculado no servidor na conclusão, com as regras do Documento-Mestre. */
export function montarResultado(respostas: Respostas, faixas: readonly Faixa[]): ResultadoSalvo {
  const resultado = calcularIndice(respostas);
  const faixa = resultado.indice === null ? null : faixaDoIndice(resultado.indice, faixas);
  return {
    ...resultado,
    versaoDoCalculo: 1,
    faixa: faixa ? { nome: faixa.nome, de: faixa.de, ate: faixa.ate } : null,
    plano: planoDeAcao(resultado),
  };
}

const NOTA = z.object({
  dimensao: z.enum(DIMENSOES),
  nota: z.number().nullable(),
  notaExibida: z.number().nullable(),
  validas: z.number(),
  respondidas: z.number(),
  parcial: z.boolean(),
});

export const RESULTADO_SALVO = z.object({
  versaoDoCalculo: z.literal(1),
  dimensoes: z.array(NOTA).length(5),
  indice: z.number().nullable(),
  provisorio: z.boolean(),
  validas: z.number(),
  respondidas: z.number(),
  faixa: z.object({ nome: z.string(), de: z.number(), ate: z.number() }).nullable(),
  plano: z.object({ prioridades: z.array(z.enum(DIMENSOES)).min(1).max(2), motivo: z.string(), empate: z.boolean() }).nullable(),
});

/** Prioridades do plano: o ajuste manual da pessoa, se houver; senão, o plano automático. */
export function prioridadesDoPlano(diagnostico: Pick<Diagnostico, 'resultado' | 'prioridadesEscolhidas'>): Dimensao[] {
  return diagnostico.prioridadesEscolhidas ?? diagnostico.resultado?.plano?.prioridades ?? [];
}

/** Chaves que mudam a nota: itens pontuáveis, escala e faixas. */
const CHAVES_DA_NOTA = new Set([...CODIGOS_DOS_ITENS, 'escala', 'faixas']);

/** O conjunto de itens que dá a nota mudou entre duas aplicações? */
export function conjuntoMudou(anterior: Record<string, string>, atual: Record<string, string>): boolean {
  for (const chave of CHAVES_DA_NOTA) {
    if (anterior[chave] !== undefined && atual[chave] !== undefined && anterior[chave] !== atual[chave]) return true;
  }
  return false;
}

/** Quantas perguntas de cada parte já têm resposta. */
export function respondidas(respostas: Respostas, codigos: readonly string[]): number {
  return codigos.filter((codigo) => {
    const resposta = respostas[codigo];
    return resposta !== undefined && !(Array.isArray(resposta) && resposta.length === 0) && resposta !== '';
  }).length;
}

/** Respostas como o banco guardou, conferidas de novo (itens de 1 a 5 ou "na"; contexto em texto ou lista). */
export function lerRespostas(bruto: Record<string, unknown>): Respostas {
  const respostas: Respostas = {};
  for (const [codigo, valor] of Object.entries(bruto)) {
    if (/^[INPFA][1-5]$/.test(codigo) && ehRespostaDoItem(valor)) respostas[codigo] = valor;
    else if (/^D(0[1-9]|1[0-7])$/.test(codigo)) {
      const contexto = limparRespostaDeContexto(valor);
      if (contexto !== null) respostas[codigo] = contexto;
    }
  }
  return respostas;
}
