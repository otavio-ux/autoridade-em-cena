import type { UsoDeTokens } from './tipos';

/** Preço em dólares por milhão de tokens. */
export interface PrecoPorMilhao {
  entrada: number;
  saida: number;
  /** Gravação em cache com validade de 5 minutos. */
  cacheEscrita: number;
  cacheLeitura: number;
}

/**
 * Tabela conferida na página oficial de preços da Anthropic
 * (https://platform.claude.com/docs/en/about-claude/pricing).
 *
 * Preços mudam. Antes do lançamento e a cada troca de modelo, confira a
 * página e atualize os valores e a data abaixo. O painel administrativo
 * poderá sobrepor esta tabela pela configuração "precos_de_ia".
 */
export const PRECOS_CONFERIDOS_EM = '2026-11-30';

export const TABELA_DE_PRECOS: Readonly<Record<string, PrecoPorMilhao>> = {
  'claude-sonnet-5-5': { entrada: 2, saida: 10, cacheEscrita: 2.5, cacheLeitura: 0.1 },
  'claude-opus-5-5': { entrada: 4, saida: 20, cacheEscrita: 5, cacheLeitura: 0.2 },
  // Preço do Haiku 5.5 para instruções de até 100 mil tokens. As nossas ficam muito abaixo disso.
  'claude-haiku-5-5': { entrada: 0.1, saida: 0.5, cacheEscrita: 0.125, cacheLeitura: 0.01 },
  'claude-fable-5-2': { entrada: 8, saida: 40, cacheEscrita: 10, cacheLeitura: 0.2 },
};

/**
 * Custo estimado de um consumo, em dólares. Devolve null quando o modelo não
 * está na tabela: preferimos registrar "custo desconhecido" a registrar zero.
 */
export function calcularCustoUsd(
  uso: UsoDeTokens,
  modelo: string,
  tabela: Readonly<Record<string, PrecoPorMilhao>> = TABELA_DE_PRECOS,
): number | null {
  const preco = tabela[modelo];
  if (!preco) return null;
  const total =
    uso.entrada * preco.entrada +
    uso.saida * preco.saida +
    uso.cacheEscrita * preco.cacheEscrita +
    uso.cacheLeitura * preco.cacheLeitura;
  return Math.round((total / 1_000_000) * 1_000_000) / 1_000_000;
}
