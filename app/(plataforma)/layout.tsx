import { LogOut } from 'lucide-react';
import type { ReactNode } from 'react';
import { sair } from '@/app/acoes';
import { podeEditar } from '@/src/nucleo/conteudo';
import { MARCA } from '@/src/nucleo/marca';
import { GavetaDoMenu } from '@/src/interface/GavetaDoMenu';
import { LinkDoPainel } from '@/src/interface/LinkDoPainel';
import { Marca } from '@/src/interface/Marca';
import { NavegacaoDoMenu } from '@/src/interface/NavegacaoDoMenu';
import { lerContexto } from '@/src/servidor/sessao';

/**
 * Moldura da área do cliente: menu lateral marfim no computador e gaveta
 * no celular. A conferência de sessão, acesso e termos fica em cada página
 * (src/servidor/sessao.ts), porque o layout não roda a cada navegação.
 */

function BotaoSair() {
  return (
    <form action={sair}>
      <button
        type="submit"
        className="flex min-h-11 w-full items-center gap-3 rounded-sutil px-3 text-[0.9375rem] hover:bg-cinza-claro"
      >
        <LogOut aria-hidden="true" size={18} strokeWidth={1.5} className="text-cinza" />
        Sair
      </button>
    </form>
  );
}

export default async function LayoutDaPlataforma({ children }: { children: ReactNode }) {
  // Só mostra o atalho do painel; quem pode abrir cada página é conferido nela.
  const contexto = await lerContexto().catch(() => null);
  const daEquipe = contexto ? podeEditar(contexto.perfil.papel) : false;
  return (
    <div className="moldura-da-plataforma min-h-dvh lg:grid lg:grid-cols-[18rem_minmax(0,1fr)]">
      <a href="#conteudo" className="pular-para-o-conteudo">
        Pular para o conteúdo
      </a>

      <header className="sticky top-0 z-10 flex h-16 items-center justify-between border-b border-cinza-claro bg-marfim px-5 lg:hidden">
        <Marca variante="topo" />
        <GavetaDoMenu cabecalho={<Marca variante="topo" />}>
          <p className="px-3 pb-6 text-[0.9375rem]">{MARCA.categoria}</p>
          <NavegacaoDoMenu id="gaveta" />
          <div className="mt-8 border-t border-cinza-claro pt-4">
            {daEquipe ? <LinkDoPainel /> : null}
            <BotaoSair />
          </div>
        </GavetaDoMenu>
      </header>

      <aside className="sticky top-0 hidden h-dvh flex-col overflow-y-auto border-r border-cinza-claro px-4 py-8 lg:flex">
        <div className="px-3">
          <Marca variante="lateral" />
        </div>
        <div className="mt-10">
          <NavegacaoDoMenu id="lateral" />
        </div>
        <div className="mt-auto border-t border-cinza-claro pt-4">
          {daEquipe ? <LinkDoPainel /> : null}
          <BotaoSair />
        </div>
      </aside>

      <main id="conteudo" className="px-5 pt-10 pb-24 sm:px-8 lg:px-16 lg:pt-16">
        <div className="max-w-[48rem]">{children}</div>
      </main>
    </div>
  );
}
