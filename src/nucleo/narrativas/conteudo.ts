import { z } from 'zod';
import type { Conteudo } from '../conteudo';

/**
 * Banco de narrativas (Documento-Mestre, seção 6): as 12 categorias com as
 * perguntas orientadoras e a ficha de cada história (6.1). O banco guarda
 * histórias reais escritas pela própria pessoa; a plataforma não inventa
 * acontecimentos. "Pessoas envolvidas" é sempre privado.
 */

export const CODIGOS_DAS_CATEGORIAS: readonly string[] = Array.from(
  { length: 12 },
  (_, indice) => `NC${String(indice + 1).padStart(2, '0')}`,
);

export interface CategoriaDeNarrativa {
  codigo: string;
  nome: string;
  perguntas: string[];
}

/** Campos da ficha 6.1, na ordem do Documento-Mestre. */
export const CAMPOS_DA_NARRATIVA = [
  'epoca',
  'envolvidos',
  'fato',
  'desafio',
  'decisao',
  'transformacao',
  'evidencia',
  'aprendizado',
  'mensagem',
  'publico',
  'territorio',
  'emocao',
  'formatos',
  'limites',
] as const;

export type CampoDaNarrativa = (typeof CAMPOS_DA_NARRATIVA)[number];
export type CamposDaNarrativa = Partial<Record<CampoDaNarrativa, string>>;

export const LIMITE_DO_CAMPO = 4000;
export const LIMITE_DO_TITULO = 160;
export const LIMITE_DE_NARRATIVAS = 200;
/** Histórias necessárias para concluir a etapa 3 dos Primeiros passos. O banco continua aberto depois. */
export const MINIMO_PARA_CONCLUIR = 3;

export interface DescricaoDoCampo {
  campo: CampoDaNarrativa;
  rotulo: string;
  dica: string;
}

export const GRUPOS_DA_FICHA: readonly { titulo: string; campos: readonly DescricaoDoCampo[] }[] = [
  {
    titulo: 'A história',
    campos: [
      { campo: 'epoca', rotulo: 'Época e contexto', dica: 'Quando e onde aconteceu.' },
      { campo: 'envolvidos', rotulo: 'Pessoas envolvidas', dica: 'Só para você lembrar. Fica privado: não entra na exportação.' },
      { campo: 'fato', rotulo: 'O que aconteceu', dica: 'O fato, do jeito que foi.' },
      { campo: 'desafio', rotulo: 'Desafio ou tensão', dica: 'O problema, o conflito ou a dúvida daquele momento.' },
      { campo: 'decisao', rotulo: 'Decisão ou ação', dica: 'O que você decidiu ou fez.' },
      {
        campo: 'transformacao',
        rotulo: 'O que mudou',
        dica: 'O resultado que dá para observar. Não precisa de número; se não houver resultado, conte o aprendizado.',
      },
    ],
  },
  {
    titulo: 'O que ela comprova e ensina',
    campos: [
      {
        campo: 'evidencia',
        rotulo: 'Evidência',
        dica: 'O que comprova a história, se existir. Se não houver, deixe em branco: não invente.',
      },
      { campo: 'aprendizado', rotulo: 'Aprendizado', dica: 'O que você aprendeu com isso.' },
      { campo: 'mensagem', rotulo: 'Mensagem central', dica: 'A ideia que a história deixa, em uma frase.' },
    ],
  },
  {
    titulo: 'Para usar em conteúdo',
    campos: [
      { campo: 'publico', rotulo: 'Público', dica: 'Para quem essa história faz mais sentido.' },
      { campo: 'territorio', rotulo: 'Território', dica: 'O tema do seu DNA com que ela conversa.' },
      { campo: 'emocao', rotulo: 'Emoção pretendida', dica: 'O que você quer que a pessoa sinta ao ouvir.' },
      { campo: 'formatos', rotulo: 'Formatos possíveis', dica: 'Vídeo curto, post, palestra, reunião, conversa com cliente.' },
      { campo: 'limites', rotulo: 'Limites e permissões', dica: 'O que não pode ser contado e as autorizações que você tem.' },
    ],
  },
];

export const ROTULOS_DOS_CAMPOS = Object.fromEntries(
  GRUPOS_DA_FICHA.flatMap((grupo) => grupo.campos.map((campo) => [campo.campo, campo.rotulo])),
) as Record<CampoDaNarrativa, string>;

export const SITUACOES_DA_NARRATIVA = ['rascunho', 'validado', 'aprovado_para_publicacao'] as const;
export type SituacaoDaNarrativa = (typeof SITUACOES_DA_NARRATIVA)[number];

export const NOMES_DAS_SITUACOES_DA_NARRATIVA: Record<SituacaoDaNarrativa, string> = {
  rascunho: 'Rascunho',
  validado: 'Validada por você',
  aprovado_para_publicacao: 'Aprovada para publicação',
};

export const EXPLICACOES_DAS_SITUACOES: Record<SituacaoDaNarrativa, string> = {
  rascunho: 'Ainda estou escrevendo.',
  validado: 'Conferi: é verdade e está completa, mas é só para uso privado por enquanto.',
  aprovado_para_publicacao: 'Pode virar conteúdo público, respeitando os limites e permissões.',
};

export interface Narrativa {
  id: string;
  categoria: string;
  titulo: string;
  campos: CamposDaNarrativa;
  situacao: SituacaoDaNarrativa;
  versao: number;
  criadoEm: string;
  atualizadoEm: string;
}

export interface ConteudoDasNarrativas {
  categorias: CategoriaDeNarrativa[];
  /** As 12 categorias estão visíveis: dá para cadastrar histórias. */
  disponivel: boolean;
  emAprovacao: boolean;
  /** "Antes/cenário, problema, decisão, transformação, significado", do Documento-Mestre. */
  estrutura: string;
  exemploFicticio: string;
}

const CATEGORIA = z.object({ categoria: z.string().min(1), perguntas: z.array(z.string().min(1)) });
const BLOCOS = z.object({
  blocos: z.array(z.object({ tipo: z.string(), rotulo: z.string().optional(), texto: z.string().optional() })),
});

export function montarConteudoDasNarrativas(conteudos: readonly Conteudo[]): ConteudoDasNarrativas {
  const categorias: CategoriaDeNarrativa[] = [];
  let emAprovacao = false;
  let estrutura = '';
  let exemploFicticio = '';
  for (const item of conteudos) {
    if (item.secao !== 'narrativas' || item.situacao === 'arquivado') continue;
    if (item.tipo === 'categoria_narrativa' && CODIGOS_DAS_CATEGORIAS.includes(item.chave)) {
      const lido = CATEGORIA.safeParse(item.dados);
      if (!lido.success) continue;
      categorias.push({ codigo: item.chave, nome: lido.data.categoria, perguntas: lido.data.perguntas });
      if (item.situacao !== 'aprovado') emAprovacao = true;
    } else if (item.chave === 'ficha_e_regras') {
      const lido = BLOCOS.safeParse(item.dados);
      if (!lido.success) continue;
      estrutura = lido.data.blocos.find((bloco) => bloco.rotulo === 'Estrutura autoral documentada')?.texto ?? '';
      exemploFicticio = lido.data.blocos.find((bloco) => bloco.rotulo === 'Exemplo fictício')?.texto ?? '';
      if (item.situacao !== 'aprovado') emAprovacao = true;
    }
  }
  categorias.sort((a, b) => a.codigo.localeCompare(b.codigo));
  return {
    categorias,
    disponivel: CODIGOS_DAS_CATEGORIAS.every((codigo) => categorias.some((categoria) => categoria.codigo === codigo)),
    emAprovacao,
    estrutura,
    exemploFicticio,
  };
}

export function nomeDaCategoria(categorias: readonly CategoriaDeNarrativa[], codigo: string): string {
  return categorias.find((categoria) => categoria.codigo === codigo)?.nome ?? `Categoria ${codigo}`;
}

/** Campos como o banco guardou, conferidos de novo. */
export function lerCamposDaNarrativa(bruto: unknown): CamposDaNarrativa {
  const campos: CamposDaNarrativa = {};
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return campos;
  for (const campo of CAMPOS_DA_NARRATIVA) {
    const valor = (bruto as Record<string, unknown>)[campo];
    if (typeof valor === 'string' && valor.trim()) campos[campo] = valor.trim().slice(0, LIMITE_DO_CAMPO);
  }
  return campos;
}

/**
 * O que ainda falta para a história ficar completa, pela regra da ficha:
 * sem conflito, perguntar; sem resultado, vale um aprendizado ou mudança
 * observável; sem prova, não inventar (a evidência é opcional).
 */
export function lacunasDaNarrativa(campos: CamposDaNarrativa): string[] {
  const lacunas: string[] = [];
  if (!campos.fato) lacunas.push('o que aconteceu');
  if (!campos.desafio) lacunas.push('o desafio ou a tensão');
  if (!campos.decisao) lacunas.push('a decisão ou ação');
  if (!campos.transformacao && !campos.aprendizado) lacunas.push('o que mudou ou o que você aprendeu');
  if (!campos.mensagem) lacunas.push('a mensagem central');
  return lacunas;
}

export const AVISO_DE_AUTORIZACAO =
  'Essa história tem pessoas envolvidas. Para aprovar para publicação, registre em "Limites e permissões" a autorização que você tem ou o que retirou para ninguém ser identificado.';

/** A história envolve pessoas e ainda não tem a autorização registrada. */
export function precisaDeAutorizacao(campos: CamposDaNarrativa): boolean {
  return Boolean(campos.envolvidos?.trim()) && !campos.limites?.trim();
}

function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** Busca sem diferenciar acentos e maiúsculas: todas as palavras precisam aparecer. */
export function buscarNarrativas(narrativas: readonly Narrativa[], filtro: { termo?: string; categoria?: string }): Narrativa[] {
  const palavras = normalizar(filtro.termo ?? '')
    .split(/\s+/)
    .filter(Boolean);
  return narrativas.filter((narrativa) => {
    if (filtro.categoria && narrativa.categoria !== filtro.categoria) return false;
    if (!palavras.length) return true;
    const texto = normalizar([narrativa.titulo, ...Object.values(narrativa.campos)].join(' '));
    return palavras.every((palavra) => texto.includes(palavra));
  });
}

export function contarPorCategoria(narrativas: readonly Narrativa[]): Map<string, number> {
  const contagem = new Map<string, number>();
  for (const narrativa of narrativas) contagem.set(narrativa.categoria, (contagem.get(narrativa.categoria) ?? 0) + 1);
  return contagem;
}
