/**
 * Regras do login por código, sem senha: formato do e-mail e do código,
 * limites contra abuso e as mensagens para a pessoa.
 */

export const LIMITES_DA_ENTRADA = {
  /** Pedidos de código por e-mail, por hora. */
  pedidosPorEmail: 5,
  /** Pedidos de código por endereço de rede, por hora (uma casa ou escritório). */
  pedidosPorRede: 20,
  janelaEmMinutos: 60,
  /** Espera mínima entre dois pedidos para o mesmo e-mail. */
  intervaloEmSegundos: 30,
  /** Tentativas de digitar cada código. */
  tentativasPorCodigo: 5,
  /** Validade do código. */
  validadeEmMinutos: 15,
} as const;

const EMAIL = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;

/** E-mail em minúsculas e sem espaços, ou null quando o formato não serve. */
export function normalizarEmail(texto: unknown): string | null {
  if (typeof texto !== 'string') return null;
  const email = texto.trim().toLowerCase();
  if (email.length > 254 || !EMAIL.test(email)) return null;
  const [local] = email.split('@');
  if (!local || local.length > 64) return null;
  return email;
}

/**
 * Os números do código, aceitando espaços e traços colados do e-mail.
 * O Supabase gera 6 números por padrão, e o painel dele permite até 10.
 */
export function normalizarCodigo(texto: unknown): string | null {
  if (typeof texto !== 'string') return null;
  const codigo = texto.replace(/[\s.-]/g, '');
  return /^\d{6,10}$/.test(codigo) ? codigo : null;
}

/** Lista de e-mails de uma variável do servidor, separados por vírgula, espaço ou linha. */
export function lerListaDeEmails(texto: string | undefined): ReadonlySet<string> {
  const emails = new Set<string>();
  for (const parte of (texto ?? '').split(/[\s,;]+/)) {
    const email = normalizarEmail(parte);
    if (email) emails.add(email);
  }
  return emails;
}

/** E-mails com acesso de teste (EMAILS_COM_ACESSO_DE_TESTE). */
export const lerEmailsDeTeste = lerListaDeEmails;

export interface ListasDePapeis {
  /** Quem aprova o conteúdo (EMAILS_DA_AUTORA). */
  autoras: ReadonlySet<string>;
  /** Quem revisa e edita no painel (EMAILS_DA_EQUIPE). */
  equipe: ReadonlySet<string>;
}

export function lerListasDePapeis(ambiente: Record<string, string | undefined>): ListasDePapeis {
  return { autoras: lerListaDeEmails(ambiente.EMAILS_DA_AUTORA), equipe: lerListaDeEmails(ambiente.EMAILS_DA_EQUIPE) };
}

export const MENSAGENS_DA_ENTRADA = {
  emailInvalido: 'Confira o e-mail. Ele precisa ter o formato nome@provedor.com.',
  codigoInvalido: 'O código tem só números, sem letras. Confira o e-mail mais recente.',
  codigoIncorreto: 'Código incorreto. Confira os números do e-mail mais recente.',
  codigoVencido: 'Este código venceu ou já foi usado. Peça um código novo.',
  tentativas: 'Foram muitas tentativas com este código. Peça um código novo.',
  semCodigoPedido: 'Peça um código para entrar.',
  falhaNoEnvio: 'Não conseguimos enviar o código agora. Tente de novo em alguns minutos.',
  falhaNaConferencia: 'Não conseguimos conferir o código agora. Tente de novo em alguns minutos.',
} as const;
