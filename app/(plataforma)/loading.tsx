/** Enquanto a página carrega os dados salvos. */
export default function Carregando() {
  return (
    <div role="status" aria-live="polite" className="border-b border-cinza-claro pb-8">
      <div aria-hidden="true" className="h-10 w-2/3 max-w-[24rem] rounded-sutil bg-cinza-claro" />
      <div aria-hidden="true" className="mt-5 h-4 w-full max-w-[32rem] rounded-sutil bg-cinza-claro" />
      <div aria-hidden="true" className="mt-2 h-4 w-4/5 max-w-[26rem] rounded-sutil bg-cinza-claro" />
      <p className="sr-only">Carregando a página.</p>
    </div>
  );
}
