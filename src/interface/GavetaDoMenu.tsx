'use client';

import { Menu, X } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * Menu no celular: o botão no topo abre uma gaveta que desce cobrindo a tela.
 * Fecha ao escolher uma página, no botão Fechar ou com a tecla Esc.
 */
export function GavetaDoMenu({ cabecalho, children }: { cabecalho: ReactNode; children: ReactNode }) {
  const gaveta = useRef<HTMLDialogElement>(null);
  const [aberta, setAberta] = useState(false);
  const caminho = usePathname();

  useEffect(() => {
    gaveta.current?.close();
  }, [caminho]);

  return (
    <>
      <button
        type="button"
        className="-mr-2 inline-flex min-h-11 items-center gap-2 px-2 text-[0.9375rem] font-semibold"
        aria-haspopup="dialog"
        aria-expanded={aberta}
        onClick={() => {
          gaveta.current?.showModal();
          setAberta(true);
        }}
      >
        <Menu aria-hidden="true" size={22} strokeWidth={1.5} />
        Menu
      </button>
      <dialog ref={gaveta} className="gaveta" aria-label="Menu" onClose={() => setAberta(false)}>
        <div className="flex h-16 flex-none items-center justify-between border-b border-cinza-claro px-5">
          {cabecalho}
          <button
            type="button"
            className="-mr-2 inline-flex min-h-11 items-center gap-2 px-2 text-[0.9375rem] font-semibold"
            onClick={() => gaveta.current?.close()}
          >
            <X aria-hidden="true" size={22} strokeWidth={1.5} />
            Fechar
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 pt-6 pb-10">{children}</div>
      </dialog>
    </>
  );
}
