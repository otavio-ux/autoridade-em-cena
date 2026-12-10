import Link from 'next/link';
import type { ReactNode } from 'react';
import { Marca } from './Marca';

/** Moldura dos textos legais (rascunhos até a revisão jurídica). */
export function Documento({ titulo, versao, children }: { titulo: string; versao: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-[44rem] px-6 pt-10 pb-24 sm:px-10 lg:pt-16">
      <Marca variante="topo" />
      <main className="mt-14">
        <h1 className="text-[2.25rem] sm:text-[2.875rem]">{titulo}</h1>
        <div className="mt-6 border-l-2 border-vinho pl-5">
          <p className="font-semibold">Rascunho para revisão jurídica</p>
          <p className="mt-1">
            Este texto ainda não é a versão final. Os pontos entre colchetes dependem de decisões comerciais. Versão{' '}
            {versao}.
          </p>
        </div>
        <div className="documento mt-10 space-y-5 [&_h2]:mt-12 [&_h2]:text-[1.5rem] [&_li]:ml-5 [&_li]:list-disc [&_li]:pl-1 [&_ul]:space-y-2">
          {children}
        </div>
        <p className="mt-16 border-t border-cinza-claro pt-6 text-[0.9375rem]">
          <Link href="/" className="link">
            Voltar para a plataforma
          </Link>
        </p>
      </main>
    </div>
  );
}
