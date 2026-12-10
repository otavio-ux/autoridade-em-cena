import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Marca } from '@/src/interface/Marca';
import { exigirPessoaComAcesso } from '@/src/servidor/sessao';
import { FormularioDeBoasVindas } from './FormularioDeBoasVindas';

export const metadata: Metadata = { title: 'Boas-vindas' };

/** Primeira entrada: como chamar a pessoa e o aceite dos termos. Depois, os Primeiros passos. */
export default async function BoasVindas() {
  const { perfil } = await exigirPessoaComAcesso();
  if (perfil.termosAceitosEm) redirect('/visao-geral');

  return (
    <div className="mx-auto max-w-[44rem] px-6 pt-10 pb-20 sm:px-10 lg:pt-16">
      <Marca variante="topo" />
      <main className="mt-14">
        <h1 className="text-[2.25rem] sm:text-[2.875rem]">Boas-vindas à Autoridade em Cena</h1>
        <p className="mt-4 max-w-[36rem] text-[1.0625rem]">
          Antes dos primeiros passos, dois pontos rápidos: como podemos te chamar e como a plataforma cuida dos seus
          dados.
        </p>
        <FormularioDeBoasVindas nomeAtual={perfil.nome ?? ''} />
      </main>
    </div>
  );
}
