import Link from 'next/link';
import { Marca } from '@/src/interface/Marca';

export default function PaginaNaoEncontrada() {
  return (
    <div className="mx-auto max-w-[44rem] px-6 pt-10 pb-20 sm:px-10 lg:pt-16">
      <Marca variante="topo" />
      <main className="mt-14">
        <h1 className="text-[2.25rem] sm:text-[2.875rem]">Página não encontrada</h1>
        <p className="mt-4 max-w-[34rem]">O endereço pode ter mudado ou ter sido digitado com algum erro.</p>
        <Link href="/" className="botao-principal mt-8">
          Ir para a plataforma
        </Link>
      </main>
    </div>
  );
}
