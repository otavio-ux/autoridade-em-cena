import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { normalizarEmail } from '@/src/nucleo/entrada';
import { MARCA } from '@/src/nucleo/marca';
import { MensagemDeSucesso } from '@/src/interface/Formulario';
import { Marca } from '@/src/interface/Marca';
import { COOKIE_DA_ENTRADA } from './estado';
import { FormularioDoCodigo, FormularioDoEmail } from './Formularios';

export const metadata: Metadata = { title: 'Entrar' };

export default async function Entrar({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { conta } = await searchParams;
  const email = normalizarEmail((await cookies()).get(COOKIE_DA_ENTRADA)?.value);

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <div className="flex flex-col justify-between px-6 pt-10 pb-10 sm:px-12 sm:pt-14 lg:border-r lg:border-cinza-claro lg:px-20 lg:py-20">
        <Marca variante="capa" />
        <p className="mt-16 hidden max-w-[24rem] border-t border-cinza-claro pt-6 font-titulo text-[1.3125rem] leading-snug italic lg:block">
          {MARCA.conceito}
        </p>
      </div>

      <main className="flex flex-col justify-center border-t border-cinza-claro px-6 pt-10 pb-16 sm:px-12 lg:border-t-0 lg:px-20 lg:py-20">
        <div className="w-full max-w-[26rem]">
          {conta === 'excluida' ? (
            <div className="mb-10 border-l-2 border-vinho pl-5">
              <MensagemDeSucesso>Sua conta e os seus dados foram excluídos.</MensagemDeSucesso>
            </div>
          ) : null}
          {email ? <FormularioDoCodigo email={email} /> : <FormularioDoEmail />}
          <p className="mt-14 border-t border-cinza-claro pt-6 font-titulo text-[1.125rem] leading-snug italic lg:hidden">
            {MARCA.conceito}
          </p>
          <p className="mt-10 flex flex-wrap gap-x-6 gap-y-2 text-[0.9375rem] lg:mt-14">
            <Link href="/termos" className="link">
              Termos de uso
            </Link>
            <Link href="/privacidade" className="link">
              Política de privacidade
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
