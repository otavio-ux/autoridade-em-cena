import { redirect } from 'next/navigation';

/** O endereço principal leva ao painel; quem não entrou é levado à entrada pelo proxy. */
export default function Inicio() {
  redirect('/visao-geral');
}
