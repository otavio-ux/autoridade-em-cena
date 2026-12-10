import { z } from 'zod';
import type { Conteudo } from './conteudo';
import { CODIGOS_DOS_ITENS, DIMENSOES, type Dimensao, type Faixa } from './indice';

/**
 * O que o diagnóstico usa do conteúdo da Aliny (seções 2 e 3 do
 * Documento-Mestre), lido do banco e conferido aqui. O banco entrega só o
 * que a pessoa pode ver: para clientes, só o aprovado.
 */

export interface PerguntaDeContexto {
  codigo: string;
  tema: string;
  pergunta: string;
  tipo: 'aberta' | 'unica' | 'multipla';
  opcoes: string[];
  dica: string | null;
  opcional: boolean;
}

export interface ItemPontuavel {
  codigo: string;
  dimensao: Dimensao;
  texto: string;
}

export interface EscalaDoDiagnostico {
  enunciado: string;
  niveis: { valor: 1 | 2 | 3 | 4 | 5; texto: string }[];
  naoSeAplica: string;
  regras: string;
}

export interface Bloco {
  tipo: string;
  texto?: string;
  rotulo?: string;
  itens?: string[];
}

export interface ConteudoDoDiagnostico {
  /** Itens pontuáveis, escala e faixas visíveis: dá para responder. */
  disponivel: boolean;
  /** Algum item usado ainda aguarda a aprovação da Aliny (só acesso de teste e equipe veem). */
  emAprovacao: boolean;
  perguntas: PerguntaDeContexto[];
  itens: ItemPontuavel[];
  escala: EscalaDoDiagnostico | null;
  faixas: Faixa[];
  /** Sinais de cada dimensão (seção 3). */
  sinais: Partial<Record<Dimensao, string>>;
  orientacao: Bloco[];
  videoZero: Bloco[];
  /**
   * Assinatura do texto de cada item usado (chave → resumo), guardada com o
   * diagnóstico: numa reaplicação, mostra se o conjunto de itens mudou.
   * (A versão do item muda também na aprovação, sem mudar o texto.)
   */
  assinaturas: Record<string, string>;
}

/** Resumo curto e estável de um texto (FNV-1a, 32 bits), para comparar conteúdos. */
export function assinatura(valor: unknown): string {
  const texto = JSON.stringify(valor);
  let resumo = 0x811c9dc5;
  for (let indice = 0; indice < texto.length; indice += 1) {
    resumo ^= texto.charCodeAt(indice);
    resumo = Math.imul(resumo, 0x01000193) >>> 0;
  }
  return resumo.toString(16).padStart(8, '0');
}

const PERGUNTA = z.object({
  codigo: z.string().regex(/^D(0[1-9]|1[0-7])$/),
  tema: z.string(),
  pergunta: z.string().min(1),
  resposta: z.object({
    tipo: z.enum(['aberta', 'unica', 'multipla']),
    opcoes: z.array(z.string().min(1)),
    dica: z.string().nullable(),
    opcional: z.boolean(),
  }),
});

const ITEM = z.object({
  codigo: z.string().regex(/^[INPFA][1-5]$/),
  dimensao: z.enum(DIMENSOES),
  texto: z.string().min(1),
});

const ESCALA = z.object({
  enunciado: z.string().min(1),
  niveis: z
    .array(
      z.object({
        valor: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
        texto: z.string().min(1),
      }),
    )
    .length(5),
  naoSeAplica: z.string().min(1),
  regras: z.string(),
});

const FAIXAS = z.object({
  faixas: z.array(z.object({ de: z.number(), ate: z.number(), nome: z.string().min(1), significado: z.string() })).length(4),
});

const PESOS = z.object({
  dimensoes: z.array(z.object({ dimensao: z.enum(DIMENSOES), sinais: z.string() })),
});

const BLOCOS = z.object({
  blocos: z.array(
    z.object({
      tipo: z.string(),
      texto: z.string().optional(),
      rotulo: z.string().optional(),
      itens: z.array(z.string()).optional(),
    }),
  ),
});

/** Faixas que cobrem de 0 a 100 sem buracos nem sobreposição. */
function faixasCoerentes(faixas: readonly Faixa[]): boolean {
  const ordenadas = [...faixas].sort((a, b) => a.de - b.de);
  return (
    ordenadas[0]?.de === 0 &&
    ordenadas.at(-1)?.ate === 100 &&
    ordenadas.every((faixa, indice) => faixa.de <= faixa.ate && (indice === 0 || faixa.de === ordenadas[indice - 1]!.ate + 1))
  );
}

export function montarConteudoDoDiagnostico(conteudos: readonly Conteudo[]): ConteudoDoDiagnostico {
  const assinaturas: Record<string, string> = {};
  let emAprovacao = false;
  const usar = (item: Conteudo) => {
    assinaturas[item.chave] = assinatura(item.dados);
    if (item.situacao !== 'aprovado') emAprovacao = true;
  };

  const perguntas: PerguntaDeContexto[] = [];
  const itens: ItemPontuavel[] = [];
  let escala: EscalaDoDiagnostico | null = null;
  let faixas: Faixa[] = [];
  const sinais: Partial<Record<Dimensao, string>> = {};
  let orientacao: Bloco[] = [];
  let videoZero: Bloco[] = [];

  for (const item of conteudos) {
    if (item.situacao === 'arquivado') continue;
    if (item.secao === 'diagnostico' && item.tipo === 'pergunta_contexto') {
      const lido = PERGUNTA.safeParse(item.dados);
      if (!lido.success) continue;
      const { codigo, tema, pergunta, resposta } = lido.data;
      perguntas.push({
        codigo,
        tema,
        pergunta,
        tipo: resposta.tipo,
        opcoes: resposta.opcoes,
        dica: resposta.dica,
        opcional: resposta.opcional,
      });
      usar(item);
    } else if (item.secao === 'diagnostico' && item.tipo === 'item_pontuavel') {
      const lido = ITEM.safeParse(item.dados);
      if (!lido.success) continue;
      itens.push(lido.data);
      usar(item);
    } else if (item.secao === 'diagnostico' && item.chave === 'escala') {
      const lido = ESCALA.safeParse(item.dados);
      if (!lido.success || lido.data.niveis.some((nivel, indice) => nivel.valor !== indice + 1)) continue;
      escala = lido.data;
      usar(item);
    } else if (item.secao === 'diagnostico' && item.chave === 'orientacao') {
      const lido = BLOCOS.safeParse(item.dados);
      if (lido.success) orientacao = lido.data.blocos;
    } else if (item.secao === 'diagnostico' && item.chave === 'video_zero') {
      const lido = BLOCOS.safeParse(item.dados);
      if (lido.success) videoZero = lido.data.blocos;
    } else if (item.secao === 'indice' && item.chave === 'faixas') {
      const lido = FAIXAS.safeParse(item.dados);
      if (!lido.success || !faixasCoerentes(lido.data.faixas)) continue;
      faixas = lido.data.faixas;
      usar(item);
    } else if (item.secao === 'indice' && item.chave === 'pesos') {
      const lido = PESOS.safeParse(item.dados);
      if (!lido.success) continue;
      for (const { dimensao, sinais: texto } of lido.data.dimensoes) sinais[dimensao] = texto;
    }
  }

  perguntas.sort((a, b) => a.codigo.localeCompare(b.codigo));
  itens.sort((a, b) => CODIGOS_DOS_ITENS.indexOf(a.codigo) - CODIGOS_DOS_ITENS.indexOf(b.codigo));
  const todosOsItens = CODIGOS_DOS_ITENS.every((codigo) => itens.some((item) => item.codigo === codigo));

  return {
    disponivel: todosOsItens && escala !== null && faixas.length === 4,
    emAprovacao,
    perguntas,
    itens,
    escala,
    faixas,
    sinais,
    orientacao,
    videoZero,
    assinaturas,
  };
}

/** Partes do questionário, na ordem: contexto, as cinco dimensões e a revisão. */
export const PARTES_DO_DIAGNOSTICO = [
  { parte: 'contexto', titulo: 'Seu contexto' },
  { parte: 'identidade', titulo: 'Identidade', dimensao: 'Identidade' },
  { parte: 'narrativa', titulo: 'Narrativa', dimensao: 'Narrativa' },
  { parte: 'performance', titulo: 'Performance', dimensao: 'Performance' },
  { parte: 'influencia', titulo: 'Influência', dimensao: 'Influência' },
  { parte: 'autoridade', titulo: 'Autoridade', dimensao: 'Autoridade' },
  { parte: 'revisao', titulo: 'Revisão' },
] as const satisfies readonly { parte: string; titulo: string; dimensao?: Dimensao }[];

export type ParteDoDiagnostico = (typeof PARTES_DO_DIAGNOSTICO)[number]['parte'];

export function parteDoDiagnostico(parte: string) {
  return PARTES_DO_DIAGNOSTICO.find((item) => item.parte === parte) ?? null;
}
