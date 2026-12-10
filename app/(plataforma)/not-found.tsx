import Link from 'next/link';

/** Endereço inexistente dentro da plataforma (ou página só da equipe, para quem não é). */
export default function PaginaNaoEncontradaNaPlataforma() {
  return (
    <div className="pt-2">
      <h1 className="text-[2.125rem] sm:text-[2.75rem]">Página não encontrada</h1>
      <p className="mt-4 max-w-[34rem]">O endereço pode ter mudado ou ter sido digitado com algum erro.</p>
      <Link href="/visao-geral" className="botao-principal mt-8">
        Ir para a visão geral
      </Link>
    </div>
  );
}
