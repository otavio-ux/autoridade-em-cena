import type { z } from 'zod';
import type { ConfiguracaoDeIA, NivelDeEsforco } from './config';

/**
 * Contrato entre o produto e o provedor de IA. O restante do núcleo só
 * conhece estes tipos, o que permite trocar de provedor (ou usar um provedor
 * de teste) sem mexer na lógica de geração.
 */

export interface BlocoDeTexto {
  texto: string;
  /**
   * Marca o fim de um trecho que se repete entre chamadas. O provedor guarda
   * esse trecho em cache e cobra uma fração do preço nas chamadas seguintes.
   */
  cache?: boolean;
}

export interface UsoDeTokens {
  /** Tokens de entrada cobrados pelo preço cheio. */
  entrada: number;
  /** Tokens de saída. Inclui o raciocínio do modelo. */
  saida: number;
  /** Tokens gravados em cache nesta chamada. */
  cacheEscrita: number;
  /** Tokens lidos do cache nesta chamada. */
  cacheLeitura: number;
}

export const USO_ZERADO: Readonly<UsoDeTokens> = Object.freeze({
  entrada: 0,
  saida: 0,
  cacheEscrita: 0,
  cacheLeitura: 0,
});

export function somarUso(a: UsoDeTokens, b: UsoDeTokens): UsoDeTokens {
  return {
    entrada: a.entrada + b.entrada,
    saida: a.saida + b.saida,
    cacheEscrita: a.cacheEscrita + b.cacheEscrita,
    cacheLeitura: a.cacheLeitura + b.cacheLeitura,
  };
}

export type MotivoDeParada = 'concluida' | 'limite_de_tokens' | 'recusa' | 'outro';

export interface PedidoAoProvedor {
  modelo: string;
  esforco: NivelDeEsforco;
  maxTokens: number;
  /** Instruções fixas do produto. Nunca recebem texto digitado pelo cliente. */
  sistema: BlocoDeTexto[];
  /** Tarefa e dados do cliente, sempre dentro de marcações de dados. */
  mensagem: BlocoDeTexto[];
  /** Estrutura que a resposta deve seguir. */
  esquema: z.ZodType;
}

export interface RespostaDoProvedor {
  /** Resposta em texto. Com saída estruturada, é um JSON. */
  texto: string;
  motivoDeParada: MotivoDeParada;
  uso: UsoDeTokens;
  modelo: string;
  idDaRequisicao: string | null;
  /**
   * Verdadeiro quando a API garantiu o formato da resposta. Falso quando foi
   * preciso pedir o JSON apenas por instrução (modo alternativo). Nos dois
   * casos a validação rígida é feita pelo nosso código.
   */
  saidaEstruturada: boolean;
}

export interface ProvedorDeIA {
  nome: string;
  gerar(pedido: PedidoAoProvedor): Promise<RespostaDoProvedor>;
}

/** O que toda função de geração precisa receber. */
export interface DependenciasDeIA {
  provedor: ProvedorDeIA;
  config: ConfiguracaoDeIA;
}
