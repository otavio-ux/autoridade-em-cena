import { Construction } from 'lucide-react';
import type { ReactNode } from 'react';
import { NOMES_DAS_FASES } from '../nucleo/marca';
import type { PaginaDoMenu } from '../nucleo/menu';

/** Título e abertura de cada página da área do cliente. */
export function CabecalhoDaPagina({
  titulo,
  descricao,
  children,
}: {
  titulo: ReactNode;
  descricao?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="border-b border-cinza-claro pb-8 lg:pb-10">
      <h1 className="text-[2.125rem] sm:text-[2.75rem]">{titulo}</h1>
      {descricao ? <p className="mt-4 max-w-[38rem] text-[1.0625rem] leading-relaxed">{descricao}</p> : null}
      {children}
    </header>
  );
}

/** Bloco de conteúdo com título editorial e uma divisória discreta embaixo. */
export function Secao({
  id,
  titulo,
  descricao,
  children,
  semDivisoria = false,
}: {
  id: string;
  titulo: ReactNode;
  descricao?: ReactNode;
  children?: ReactNode;
  semDivisoria?: boolean;
}) {
  return (
    <section aria-labelledby={id} className={semDivisoria ? 'py-10 lg:py-12' : 'border-b border-cinza-claro py-10 lg:py-12'}>
      <h2 id={id} className="text-[1.625rem] sm:text-[1.875rem]">
        {titulo}
      </h2>
      {descricao ? <p className="mt-3 max-w-[38rem]">{descricao}</p> : null}
      {children}
    </section>
  );
}

/** Aviso de fase: o que ainda está em construção e do que depende. */
export function AvisoDeConstrucao({ fase, dependeDaAliny }: { fase: number; dependeDaAliny?: string }) {
  return (
    <div className="flex gap-4 border-l-2 border-vinho py-1 pl-5">
      <Construction aria-hidden="true" size={22} strokeWidth={1.5} className="mt-0.5 flex-none text-vinho" />
      <div>
        <p className="font-semibold">Em construção</p>
        <p className="mt-1">
          Esta área chega na fase {fase}, {NOMES_DAS_FASES[fase] ?? 'a definir'}.
        </p>
        {dependeDaAliny ? <p className="mt-1">Depende de material da Aliny: {dependeDaAliny}.</p> : null}
      </div>
    </div>
  );
}

/** Página do menu que ainda não funciona: diz o que vai ter e quando chega, sem botões falsos. */
export function PaginaEmConstrucao({ pagina }: { pagina: PaginaDoMenu }) {
  return (
    <>
      <CabecalhoDaPagina titulo={pagina.titulo} descricao={pagina.descricao}>
        <div className="mt-8">
          <AvisoDeConstrucao fase={pagina.fase} dependeDaAliny={pagina.dependeDaAliny} />
        </div>
      </CabecalhoDaPagina>
      <Secao id="o-que-vai-ter" titulo="O que você vai encontrar aqui" semDivisoria>
        <ul className="mt-6 border-t border-cinza-claro">
          {pagina.recursos.map((recurso) => (
            <li key={recurso} className="flex gap-4 border-b border-cinza-claro py-4">
              <span aria-hidden="true" className="mt-[0.5625rem] size-2 flex-none rotate-45 border border-vinho" />
              <span>{recurso}</span>
            </li>
          ))}
        </ul>
      </Secao>
    </>
  );
}
