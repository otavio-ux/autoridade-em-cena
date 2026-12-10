import type { Metadata } from 'next';
import { paginaDoMenu } from '@/src/nucleo/menu';
import { PaginaEmConstrucao } from '@/src/interface/Pagina';
import { exigirPessoa } from '@/src/servidor/sessao';

const pagina = paginaDoMenu('/laboratorio-de-comunicacao');

export const metadata: Metadata = { title: pagina.titulo };

export default async function LaboratorioDeComunicacao() {
  await exigirPessoa();
  return <PaginaEmConstrucao pagina={pagina} />;
}
