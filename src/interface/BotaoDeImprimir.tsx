'use client';

import { Printer } from 'lucide-react';

export function BotaoDeImprimir() {
  return (
    <button type="button" className="botao-secundario" onClick={() => window.print()}>
      <Printer aria-hidden="true" size={18} strokeWidth={1.5} />
      Imprimir ou salvar em PDF
    </button>
  );
}
