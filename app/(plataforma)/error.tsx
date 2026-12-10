'use client';

import { CircleAlert } from 'lucide-react';

/** Falha ao abrir uma página da área do cliente: explica e oferece tentar de novo. */
export default function ErroNaPagina({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="border-l-2 border-vinho pl-5">
      <h1 className="flex items-center gap-3 text-[1.875rem]">
        <CircleAlert aria-hidden="true" size={26} strokeWidth={1.5} className="text-vinho" />
        Não conseguimos abrir esta página
      </h1>
      <p className="mt-3 max-w-[34rem]">
        Pode ser uma instabilidade passageira. Nada do que você salvou foi perdido. Tente de novo em alguns instantes.
      </p>
      <button type="button" className="botao-principal mt-6" onClick={() => reset()}>
        Tentar de novo
      </button>
    </div>
  );
}
