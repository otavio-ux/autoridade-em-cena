import { z } from 'zod';
import type { Conteudo } from '../conteudo';
import { PlanoSalvoSchema, type PlanoSalvo } from './esquema';

/**
 * Minha autoridade (Documento-Mestre, seção 7): as quatro fontes
 * (Conhecimento, Experiência, Visão e Prova), os territórios, as atividades
 * práticas e o plano inicial. A pessoa registra o que já existe; a
 * plataforma não exige exposição desnecessária.
 */

export const FONTES = ['conhecimento', 'experiencia', 'visao', 'prova'] as const;
export type Fonte = (typeof FONTES)[number];

export const NOMES_DAS_FONTES: Record<Fonte, string> = {
  conhecimento: 'Conhecimento',
  experiencia: 'Experiência',
  visao: 'Visão',
  prova: 'Prova',
};

export const PERGUNTAS_DAS_FONTES: Record<Fonte, string> = {
  conhecimento: 'O que você sabe explicar e ensinar?',
  experiencia: 'O que você já fez e viveu na prática?',
  visao: 'O que você pensa sobre a sua área, com fundamento?',
  prova: 'O que pode ser demonstrado, com autorização quando envolve outras pessoas?',
};

export interface EntradaDaFonte {
  texto: string;
  demonstravel: boolean;
  fonteEPublico: string;
}

export interface RegistroDeAtividade {
  feita: boolean;
  registro: string;
  em: string;
}

export interface MapaDeAutoridade {
  fontes: Record<Fonte, EntradaDaFonte[]>;
  territorios: string[];
  atividades: Record<string, RegistroDeAtividade>;
  plano: PlanoSalvo | null;
  planoGeradoEm: string | null;
  planoVersao: number;
  atualizadoEm: string | null;
}

export const MAXIMO_POR_FONTE = 10;
export const MAXIMO_DE_TERRITORIOS = 6;
export const MINIMO_DE_TERRITORIOS = 3;
export const LIMITE_DA_ENTRADA = 500;
export const LIMITE_DA_FONTE_E_PUBLICO = 300;
export const LIMITE_DO_TERRITORIO = 160;
export const LIMITE_DO_REGISTRO = 2000;

export const CODIGOS_DAS_ATIVIDADES: readonly string[] = Array.from(
  { length: 10 },
  (_, indice) => `AT${String(indice + 1).padStart(2, '0')}`,
);

export function mapaVazio(): MapaDeAutoridade {
  return {
    fontes: { conhecimento: [], experiencia: [], visao: [], prova: [] },
    territorios: [],
    atividades: {},
    plano: null,
    planoGeradoEm: null,
    planoVersao: 0,
    atualizadoEm: null,
  };
}

const ENTRADA = z.object({ texto: z.string(), demonstravel: z.boolean(), fonteEPublico: z.string() });
const REGISTRO = z.object({ feita: z.boolean(), registro: z.string(), em: z.string() });

/** O mapa como o banco guardou, conferido de novo. */
export function lerMapa(
  linha: {
    fontes?: unknown;
    territorios?: unknown;
    atividades?: unknown;
    plano?: unknown;
    plano_gerado_em?: unknown;
    plano_versao?: unknown;
    atualizado_em?: unknown;
  } | null,
): MapaDeAutoridade {
  const mapa = mapaVazio();
  if (!linha) return mapa;
  const fontes = linha.fontes && typeof linha.fontes === 'object' ? (linha.fontes as Record<string, unknown>) : {};
  for (const fonte of FONTES) {
    const lista = Array.isArray(fontes[fonte]) ? (fontes[fonte] as unknown[]) : [];
    mapa.fontes[fonte] = lista
      .map((entrada) => ENTRADA.safeParse(entrada))
      .filter((lido) => lido.success && lido.data.texto.trim())
      .map((lido) => lido.data!)
      .slice(0, MAXIMO_POR_FONTE);
  }
  mapa.territorios = (Array.isArray(linha.territorios) ? linha.territorios : [])
    .filter((territorio): territorio is string => typeof territorio === 'string' && territorio.trim() !== '')
    .slice(0, MAXIMO_DE_TERRITORIOS);
  if (linha.atividades && typeof linha.atividades === 'object') {
    for (const [codigo, valor] of Object.entries(linha.atividades as Record<string, unknown>)) {
      const lido = REGISTRO.safeParse(valor);
      if (CODIGOS_DAS_ATIVIDADES.includes(codigo) && lido.success) mapa.atividades[codigo] = lido.data;
    }
  }
  const plano = PlanoSalvoSchema.safeParse(linha.plano);
  mapa.plano = plano.success ? plano.data : null;
  mapa.planoGeradoEm = typeof linha.plano_gerado_em === 'string' ? linha.plano_gerado_em : null;
  mapa.planoVersao = typeof linha.plano_versao === 'number' ? linha.plano_versao : 0;
  mapa.atualizadoEm = typeof linha.atualizado_em === 'string' ? linha.atualizado_em : null;
  return mapa;
}

/** O que falta para concluir a etapa 4 e gerar o plano: uma entrada em cada fonte e três territórios. */
export function faltasDoMapa(mapa: Pick<MapaDeAutoridade, 'fontes' | 'territorios'>): string[] {
  const faltas = FONTES.filter((fonte) => mapa.fontes[fonte].length === 0).map(
    (fonte) => `uma entrada em ${NOMES_DAS_FONTES[fonte]}`,
  );
  const territorios = MINIMO_DE_TERRITORIOS - mapa.territorios.length;
  if (territorios > 0) faltas.push(territorios === 1 ? 'mais 1 território' : `mais ${territorios} territórios`);
  return faltas;
}

export function juntarFaltas(faltas: readonly string[]): string {
  if (faltas.length <= 1) return faltas[0] ?? '';
  return `${faltas.slice(0, -1).join(', ')} e ${faltas.at(-1)}`;
}

export interface AtividadeDeAutoridade {
  codigo: string;
  titulo: string;
  /** "Atividade extra" no Documento-Mestre. */
  extra: boolean;
  objetivoEPasso: string;
  exemplo: string;
  tempo: string;
  entrega: string;
}

export interface FichaDeTecnica {
  titulo: string;
  tecnica: string;
  porQue: string;
  adaptacao: string;
  evitar: string;
  exemplo: string;
}

export interface ConteudoDaAutoridade {
  atividades: AtividadeDeAutoridade[];
  /** As 10 atividades estão visíveis. */
  disponivel: boolean;
  emAprovacao: boolean;
  /** Fichas 26 (Quatro fontes de autoridade) e 27 (Mapa de memória e repetição), quando visíveis. */
  fichas: FichaDeTecnica[];
  /** Orientação da seção 7, para a IA (não aparece para a pessoa). */
  orientacao: string;
}

const ATIVIDADE = z.object({
  titulo: z.string().min(1),
  extra: z.boolean(),
  objetivoEPasso: z.string(),
  exemplo: z.string(),
  tempo: z.string(),
  entrega: z.string(),
});

const FICHA = z.object({
  titulo: z.string(),
  tecnica: z.string(),
  porQue: z.string(),
  adaptacao: z.string(),
  evitar: z.string(),
  exemplo: z.string(),
});

const FICHAS_DA_AUTORIDADE = ['FICHA26', 'FICHA27'];

export function montarConteudoDaAutoridade(conteudos: readonly Conteudo[]): ConteudoDaAutoridade {
  const atividades: AtividadeDeAutoridade[] = [];
  const fichas: FichaDeTecnica[] = [];
  let emAprovacao = false;
  let orientacao = '';
  for (const item of conteudos) {
    if (item.situacao === 'arquivado') continue;
    if (item.secao === 'autoridade' && item.tipo === 'atividade' && CODIGOS_DAS_ATIVIDADES.includes(item.chave)) {
      const lido = ATIVIDADE.safeParse(item.dados);
      if (!lido.success) continue;
      atividades.push({ codigo: item.chave, ...lido.data });
      if (item.situacao !== 'aprovado') emAprovacao = true;
    } else if (item.secao === 'autoridade' && item.chave === 'orientacao') {
      const lido = z.object({ blocos: z.array(z.object({ texto: z.string().optional() })) }).safeParse(item.dados);
      if (lido.success) orientacao = lido.data.blocos.map((bloco) => bloco.texto ?? '').join('\n');
    } else if (item.secao === 'tecnicas' && FICHAS_DA_AUTORIDADE.includes(item.chave)) {
      const lido = FICHA.safeParse(item.dados);
      if (lido.success) fichas.push(lido.data);
    }
  }
  atividades.sort((a, b) => a.codigo.localeCompare(b.codigo));
  return {
    atividades,
    disponivel: CODIGOS_DAS_ATIVIDADES.every((codigo) => atividades.some((atividade) => atividade.codigo === codigo)),
    emAprovacao,
    fichas,
    orientacao,
  };
}
