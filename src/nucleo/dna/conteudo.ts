import { z } from 'zod';
import type { Conteudo } from '../conteudo';

/**
 * O que o DNA usa do conteúdo da Aliny (seções 4 e 5 do Documento-Mestre):
 * as perguntas do questionário de identidade, as regras de geração e os
 * exemplos fictícios. O banco entrega só o que a pessoa pode ver.
 */

export interface PerguntaDeIdentidade {
  codigo: string;
  tema: string;
  pergunta: string;
  boaResposta: string;
}

export type RespostaDeIdentidade = { texto: string } | { naoSeiAinda: true };

export type RespostasDeIdentidade = Record<string, RespostaDeIdentidade>;

export const CODIGOS_DE_IDENTIDADE: readonly string[] = Array.from(
  { length: 18 },
  (_, indice) => `ID${String(indice + 1).padStart(2, '0')}`,
);

export const PARTES_DA_IDENTIDADE = [
  { parte: '1', titulo: 'Quem você é', codigos: ['ID01', 'ID02', 'ID03', 'ID04', 'ID05'] },
  {
    parte: '2',
    titulo: 'O que você defende e a imagem que quer construir',
    codigos: ['ID06', 'ID07', 'ID08', 'ID09', 'ID10', 'ID11', 'ID12'],
  },
  { parte: '3', titulo: 'Para quem você fala, do seu jeito', codigos: ['ID13', 'ID14', 'ID15', 'ID16', 'ID17', 'ID18'] },
] as const;

/** Respostas com texto necessárias para gerar o DNA (com poucas, a IA aponta as lacunas). */
export const MINIMO_PARA_GERAR = 3;

const PERGUNTA = z.object({ tema: z.string(), pergunta: z.string().min(1), boaResposta: z.string() });

export interface ConteudoDoDna {
  perguntas: PerguntaDeIdentidade[];
  /** As 18 perguntas estão visíveis: dá para responder. */
  disponivel: boolean;
  emAprovacao: boolean;
  passos: string[];
  regra: string;
  exemplos: { titulo: string; premissa: string; itens: { item: string; texto: string }[] }[];
}

const EXEMPLO = z.object({
  titulo: z.string(),
  premissa: z.string(),
  itens: z.array(z.object({ item: z.string(), texto: z.string() })),
});

export function montarConteudoDoDna(conteudos: readonly Conteudo[]): ConteudoDoDna {
  let emAprovacao = false;
  const perguntas: PerguntaDeIdentidade[] = [];
  let passos: string[] = [];
  let regra = '';
  const exemplos: ConteudoDoDna['exemplos'] = [];

  for (const item of conteudos) {
    if (item.situacao === 'arquivado') continue;
    if (item.secao === 'identidade' && item.tipo === 'pergunta_identidade') {
      const lido = PERGUNTA.safeParse(item.dados);
      if (!lido.success || !CODIGOS_DE_IDENTIDADE.includes(item.chave)) continue;
      perguntas.push({ codigo: item.chave, ...lido.data });
      if (item.situacao !== 'aprovado') emAprovacao = true;
    } else if (item.secao === 'identidade' && item.chave === 'geracao_do_dna') {
      const lido = z.object({ passos: z.array(z.string()), regra: z.string() }).safeParse(item.dados);
      if (lido.success) ({ passos, regra } = lido.data);
    } else if (item.secao === 'dna_exemplos' && item.tipo === 'dna_exemplo') {
      const lido = EXEMPLO.safeParse(item.dados);
      if (lido.success) exemplos.push(lido.data);
    }
  }
  perguntas.sort((a, b) => a.codigo.localeCompare(b.codigo));
  return {
    perguntas,
    disponivel: CODIGOS_DE_IDENTIDADE.every((codigo) => perguntas.some((pergunta) => pergunta.codigo === codigo)),
    emAprovacao,
    passos,
    regra,
    exemplos,
  };
}

/** Respostas como o banco guardou, conferidas de novo. */
export function lerRespostasDeIdentidade(bruto: unknown): RespostasDeIdentidade {
  const respostas: RespostasDeIdentidade = {};
  if (!bruto || typeof bruto !== 'object') return respostas;
  for (const [codigo, valor] of Object.entries(bruto as Record<string, unknown>)) {
    if (!CODIGOS_DE_IDENTIDADE.includes(codigo) || !valor || typeof valor !== 'object') continue;
    const resposta = valor as Record<string, unknown>;
    if (typeof resposta.texto === 'string' && resposta.texto.trim())
      respostas[codigo] = { texto: resposta.texto.trim().slice(0, 4000) };
    else if (resposta.naoSeiAinda === true) respostas[codigo] = { naoSeiAinda: true };
  }
  return respostas;
}

export function respondidasComTexto(
  respostas: RespostasDeIdentidade,
  codigos: readonly string[] = CODIGOS_DE_IDENTIDADE,
): number {
  return codigos.filter((codigo) => {
    const resposta = respostas[codigo];
    return resposta !== undefined && 'texto' in resposta;
  }).length;
}

export function respondidasOuPuladas(
  respostas: RespostasDeIdentidade,
  codigos: readonly string[] = CODIGOS_DE_IDENTIDADE,
): number {
  return codigos.filter((codigo) => respostas[codigo] !== undefined).length;
}
