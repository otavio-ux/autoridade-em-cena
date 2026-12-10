import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { sair } from '@/app/acoes';
import { FormularioDeExclusao } from '@/app/(plataforma)/minha-conta/Formularios';
import { dataPorExtenso } from '@/src/nucleo/textos';
import { Marca } from '@/src/interface/Marca';
import { fonteDaSessao } from '@/src/servidor/fontes';
import { lerContexto } from '@/src/servidor/sessao';

export const metadata: Metadata = { title: 'Acesso encerrado' };

/** Para quem entrou, mas não tem um acesso ativo (prazo terminou ou compra cancelada). */
export default async function SemAcesso() {
  const contexto = await lerContexto();
  if (!contexto) redirect('/entrar');
  if (contexto.acesso) redirect('/visao-geral');
  const ultimo = await (await fonteDaSessao()).ultimoAcesso();
  const terminou = ultimo && new Date(ultimo.fim) <= new Date() ? ultimo.fim : null;

  return (
    <div className="mx-auto max-w-[44rem] px-6 pt-10 pb-20 sm:px-10 lg:pt-16">
      <Marca variante="topo" />
      <main className="mt-14">
        <h1 className="text-[2.25rem] sm:text-[2.875rem]">Seu acesso não está ativo</h1>
        <p className="mt-4 max-w-[36rem] text-[1.0625rem]">
          {terminou
            ? `O seu período de acesso à plataforma terminou em ${dataPorExtenso(terminou)}.`
            : `Não encontramos um acesso ativo para ${contexto.perfil.email}.`}{' '}
          Os documentos que você exportou e a IA configurada na sua conta continuam com você.
        </p>
        <form action={sair} className="mt-8">
          <button type="submit" className="botao-secundario">
            Sair
          </button>
        </form>

        <section aria-labelledby="seus-dados" className="mt-14 border-t border-cinza-claro pt-10">
          <h2 id="seus-dados" className="text-[1.625rem]">
            Seus dados
          </h2>
          <p className="mt-3 max-w-[36rem]">
            Você pode{' '}
            <a href="/minha-conta/exportar" className="link" download>
              baixar uma cópia dos seus dados
            </a>{' '}
            ou excluir a sua conta.
          </p>
          <FormularioDeExclusao />
        </section>
      </main>
    </div>
  );
}
