/** Estado dos formulários da entrada (fora do arquivo de ações, que só exporta funções). */
export interface EstadoDaEntrada {
  erro: string | null;
  aviso: string | null;
  /** O e-mail digitado, para o campo não se apagar depois de um erro. */
  email: string | null;
  /** O código digitado, pelo mesmo motivo. */
  codigo?: string | null;
  /** O código venceu ou acabaram as tentativas: só um código novo resolve. */
  pedirOutro: boolean;
}

export const ENTRADA_INICIAL: EstadoDaEntrada = { erro: null, aviso: null, email: null, pedirOutro: false };

export const COOKIE_DA_ENTRADA = 'aec_entrada';
