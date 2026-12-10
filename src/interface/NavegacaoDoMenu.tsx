'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MENU, estaAberta } from '../nucleo/menu';
import { Icone } from './Icone';

/** Menu da área do cliente. O item aberto fica em vinho, com texto marfim. */
export function NavegacaoDoMenu({ id }: { id: string }) {
  const caminho = usePathname();
  return (
    <nav aria-label="Menu principal">
      {MENU.map((grupo, indice) => {
        const idDoGrupo = `${id}-grupo-${indice}`;
        return (
          <div key={grupo.titulo} className={indice === 0 ? '' : 'mt-7 lg:mt-6'}>
            <p id={idDoGrupo} className="px-3 text-[0.75rem] leading-none font-semibold tracking-[0.08em]">
              {grupo.titulo}
            </p>
            <ul aria-labelledby={idDoGrupo} className="mt-2.5 space-y-0.5">
              {grupo.paginas.map((pagina) => {
                const aberta = estaAberta(pagina.caminho, caminho);
                return (
                  <li key={pagina.caminho}>
                    <Link
                      href={pagina.caminho}
                      aria-current={aberta ? 'page' : undefined}
                      className={
                        aberta
                          ? 'flex min-h-11 items-center gap-3 rounded-sutil bg-vinho px-3 text-[0.9375rem] text-marfim lg:min-h-10'
                          : 'flex min-h-11 items-center gap-3 rounded-sutil px-3 text-[0.9375rem] hover:bg-cinza-claro lg:min-h-10'
                      }
                    >
                      <Icone nome={pagina.icone} className={aberta ? 'text-marfim' : 'text-cinza'} />
                      <span>{pagina.titulo}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}
