import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { COOKIE_DA_PREVIA, lerSupabase, modoDePrevia } from './src/servidor/ambiente';

/**
 * Porta da plataforma, antes de cada página.
 *
 * Renova a sessão do Supabase (os cookies de login) e manda quem não entrou
 * para a página de entrada. É só a primeira barreira: cada página e cada
 * ação confere de novo a sessão, o acesso e o aceite dos termos
 * (src/servidor/sessao.ts), e o banco só entrega as linhas da própria pessoa.
 */

const LIVRES = new Set(['/entrar', '/termos', '/privacidade']);

function ehNavegacao(pedido: NextRequest): boolean {
  return pedido.method === 'GET' && (pedido.headers.get('accept') ?? '').includes('text/html');
}

/** Redireciona levando os cookies que a renovação da sessão gravou ou apagou. */
function redirecionar(pedido: NextRequest, destino: string, base: NextResponse): NextResponse {
  const resposta = NextResponse.redirect(new URL(destino, pedido.url), 303);
  for (const cookie of base.cookies.getAll()) resposta.cookies.set(cookie);
  resposta.headers.set('Cache-Control', 'private, no-store');
  return resposta;
}

export async function proxy(pedido: NextRequest): Promise<NextResponse> {
  const caminho = pedido.nextUrl.pathname;
  const livre = LIVRES.has(caminho);

  if (modoDePrevia()) {
    const logado = Boolean(pedido.cookies.get(COOKIE_DA_PREVIA)?.value);
    const resposta = NextResponse.next();
    if (!logado && !livre && ehNavegacao(pedido)) return redirecionar(pedido, '/entrar', resposta);
    if (logado && caminho === '/entrar' && ehNavegacao(pedido)) return redirecionar(pedido, '/', resposta);
    return resposta;
  }

  const supabase = lerSupabase();
  if (!supabase) {
    // Sem a integração configurada, só as páginas livres abrem (a entrada explica o erro ao pedir o código).
    if (livre) return NextResponse.next();
    return ehNavegacao(pedido)
      ? redirecionar(pedido, '/entrar', NextResponse.next())
      : new NextResponse(null, { status: 503 });
  }

  let resposta = NextResponse.next({ request: pedido });
  const cliente = createServerClient(supabase.url, supabase.chavePublica, {
    cookies: {
      getAll: () => pedido.cookies.getAll(),
      setAll: (lista, cabecalhos) => {
        for (const { name, value } of lista) pedido.cookies.set(name, value);
        resposta = NextResponse.next({ request: pedido });
        for (const { name, value, options } of lista) resposta.cookies.set(name, value, options);
        for (const [nome, valor] of Object.entries(cabecalhos)) resposta.headers.set(nome, valor);
      },
    },
  });

  const { data } = await cliente.auth.getClaims();
  const logado = Boolean(data?.claims?.sub);

  // Só navegações são redirecionadas; ações e rotas conferem a sessão por conta própria.
  if (!logado && !livre && ehNavegacao(pedido)) return redirecionar(pedido, '/entrar', resposta);
  if (logado && caminho === '/entrar' && ehNavegacao(pedido)) return redirecionar(pedido, '/', resposta);
  return resposta;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icon.svg|robots.txt).*)'],
};
