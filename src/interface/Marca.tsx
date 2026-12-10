import Link from 'next/link';
import { MARCA } from '../nucleo/marca';

/**
 * Cabeçalho da plataforma: nome, criadora e categoria (briefing, seção 5).
 * - capa: página de entrada, em tamanho de título.
 * - lateral: topo do menu no computador.
 * - topo: barra do celular, em duas linhas (a categoria aparece no menu).
 */
export function Marca({ variante }: { variante: 'capa' | 'lateral' | 'topo' }) {
  if (variante === 'capa') {
    return (
      <div>
        <p className="font-titulo text-[2.625rem] leading-[1.02] font-medium sm:text-[3.5rem] lg:text-[4.5rem]">
          <span className="block">Autoridade</span>
          <span className="block">em Cena</span>
        </p>
        <p className="mt-3 font-titulo text-[1.1875rem] text-vinho italic sm:text-[1.375rem]">{MARCA.criadora}</p>
        <p className="mt-5 max-w-[22rem] leading-snug sm:mt-8 sm:text-lg">{MARCA.categoria}</p>
      </div>
    );
  }

  if (variante === 'lateral') {
    return (
      <Link href="/visao-geral" className="block no-underline">
        <span className="block font-titulo text-[1.5rem] leading-[1.1] font-medium">{MARCA.produto}</span>
        <span className="mt-1 block font-titulo text-[1.0625rem] text-vinho italic">{MARCA.criadora}</span>
        <span className="mt-3 block text-[0.8125rem] leading-snug">{MARCA.categoria}</span>
      </Link>
    );
  }

  return (
    <Link href="/visao-geral" className="block no-underline">
      <span className="block font-titulo text-[1.1875rem] leading-[1.1] font-medium">{MARCA.produto}</span>
      <span className="block font-titulo text-[0.9375rem] leading-[1.2] text-vinho italic">{MARCA.criadora}</span>
    </Link>
  );
}
