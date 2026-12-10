/**
 * Leitura das variáveis do servidor. Não importa 'server-only' porque o
 * proxy.ts também usa este arquivo; nada aqui guarda ou devolve segredos
 * para o navegador.
 */

type Ambiente = Record<string, string | undefined>;

export interface ConfiguracaoDoSupabase {
  url: string;
  /** Chave pública (anon ou publishable): só funciona com a segurança por linha do banco. */
  chavePublica: string;
}

function primeiro(ambiente: Ambiente, nomes: readonly string[]): string | null {
  for (const nome of nomes) {
    const valor = ambiente[nome]?.trim();
    if (valor) return valor;
  }
  return null;
}

/** Endereço e chave pública do Supabase, criados pela integração da Vercel. */
export function lerSupabase(ambiente: Ambiente = process.env): ConfiguracaoDoSupabase | null {
  const url = primeiro(ambiente, ['SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL']);
  const chavePublica = primeiro(ambiente, [
    'SUPABASE_PUBLISHABLE_KEY',
    'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
    'SUPABASE_ANON_KEY',
    'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  ]);
  if (!url || !chavePublica) return null;
  try {
    if (new URL(url).protocol !== 'https:') return null;
  } catch {
    return null;
  }
  return { url, chavePublica };
}

/** Chave secreta do Supabase (ignora a segurança por linha). Só o servidor usa. */
export function lerChaveSecreta(ambiente: Ambiente = process.env): string | null {
  return primeiro(ambiente, ['SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY']);
}

/**
 * Prévia local: roda a plataforma no computador, sem Supabase e sem e-mail,
 * com dados guardados na memória. Nunca liga na Vercel (VERCEL existe lá
 * na publicação e no funcionamento), mesmo que PREVIA_LOCAL seja definida.
 */
export function modoDePrevia(ambiente: Ambiente = process.env): boolean {
  return ambiente.PREVIA_LOCAL === '1' && !ambiente.VERCEL && !ambiente.VERCEL_ENV;
}

/** Cookie da prévia local, no lugar da sessão do Supabase. */
export const COOKIE_DA_PREVIA = 'aec_previa';
