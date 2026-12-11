/**
 * Configuração da IA: modelo, esforço e tetos de cada tarefa. Tudo pode
 * mudar por variável do servidor, sem mexer na lógica.
 */

export const NIVEIS_DE_ESFORCO = ['low', 'medium', 'high', 'xhigh', 'max'] as const;
export type NivelDeEsforco = (typeof NIVEIS_DE_ESFORCO)[number];

/** Modelo padrão. Conferido na documentação da Anthropic em 30/11/2026. */
export const MODELO_PADRAO = 'claude-sonnet-5-5';

export interface ConfiguracaoDeIA {
  modelo: string;
  esforcoDaInterpretacao: NivelDeEsforco;
  maxTokensDaInterpretacao: number;
  esforcoDoDna: NivelDeEsforco;
  maxTokensDoDna: number;
  esforcoDoPlano: NivelDeEsforco;
  maxTokensDoPlano: number;
  /** Quantas vezes pedimos correção quando a saída reprova na validação. */
  maxReparos: number;
  /** Tempo máximo de espera por chamada, em milissegundos. */
  tempoLimiteMs: number;
}

function lerEsforco(valor: string | undefined, padrao: NivelDeEsforco): NivelDeEsforco {
  const normalizado = valor?.trim().toLowerCase();
  return normalizado && (NIVEIS_DE_ESFORCO as readonly string[]).includes(normalizado) ? (normalizado as NivelDeEsforco) : padrao;
}

function lerInteiro(valor: string | undefined, padrao: number, minimo: number, maximo: number): number {
  const numero = Number.parseInt(valor ?? '', 10);
  if (!Number.isFinite(numero)) return padrao;
  return Math.min(maximo, Math.max(minimo, numero));
}

export function lerConfiguracaoDeIA(ambiente: Record<string, string | undefined> = process.env): ConfiguracaoDeIA {
  return {
    modelo: ambiente.IA_MODELO?.trim() || MODELO_PADRAO,
    esforcoDaInterpretacao: lerEsforco(ambiente.IA_ESFORCO_INTERPRETACAO, 'medium'),
    maxTokensDaInterpretacao: lerInteiro(ambiente.IA_MAX_TOKENS_INTERPRETACAO, 8000, 2000, 32000),
    esforcoDoDna: lerEsforco(ambiente.IA_ESFORCO_DNA, 'medium'),
    maxTokensDoDna: lerInteiro(ambiente.IA_MAX_TOKENS_DNA, 16000, 4000, 48000),
    esforcoDoPlano: lerEsforco(ambiente.IA_ESFORCO_PLANO, 'medium'),
    maxTokensDoPlano: lerInteiro(ambiente.IA_MAX_TOKENS_PLANO, 10000, 3000, 32000),
    maxReparos: lerInteiro(ambiente.IA_MAX_REPAROS, 1, 0, 3),
    // Abaixo do tempo máximo das funções da Vercel (300 s), com folga para gravar o resultado.
    tempoLimiteMs: lerInteiro(ambiente.IA_TEMPO_LIMITE_MS, 200_000, 30_000, 270_000),
  };
}
