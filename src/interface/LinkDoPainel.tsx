'use client';

import { FilePenLine } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

/** Atalho do painel de conteúdo, só para equipe e autora. Aberto, fica em vinho como o menu. */
export function LinkDoPainel() {
  const aberto = usePathname().startsWith('/painel');
  return (
    <Link
      href="/painel"
      aria-current={aberto ? 'page' : undefined}
      className={
        aberto
          ? 'flex min-h-11 items-center gap-3 rounded-sutil bg-vinho px-3 text-[0.9375rem] text-marfim'
          : 'flex min-h-11 items-center gap-3 rounded-sutil px-3 text-[0.9375rem] hover:bg-cinza-claro'
      }
    >
      <FilePenLine aria-hidden="true" size={18} strokeWidth={1.5} className={aberto ? 'text-marfim' : 'text-cinza'} />
      Painel de conteúdo
    </Link>
  );
}
