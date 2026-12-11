'use client';

import { CircleAlert, CircleCheck } from 'lucide-react';
import type { SituacaoDoSalvamento } from './useSalvamentoAutomatico';

/** Rodapé fixo dos questionários: situação do salvamento e os botões de voltar e continuar. */
export function BarraDoQuestionario({
  status,
  mensagem,
  saindo,
  anterior,
  proxima,
  irPara,
}: {
  status: SituacaoDoSalvamento | null;
  mensagem: string | null;
  saindo: boolean;
  anterior: { href: string; rotulo: string } | null;
  proxima: { href: string; rotulo: string };
  irPara: (destino: string) => void;
}) {
  return (
    <div className="sticky bottom-0 -mx-5 mt-12 border-t border-cinza-claro bg-marfim px-5 py-4 sm:-mx-8 sm:px-8 lg:mx-0 lg:px-0">
      <p aria-live="polite" className="mb-3 flex min-h-6 items-center gap-2 text-[0.9375rem]">
        {status === 'salvo' ? (
          <>
            <CircleCheck aria-hidden="true" size={18} strokeWidth={1.75} className="text-vinho" />
            Respostas salvas.
          </>
        ) : status === 'salvando' ? (
          'Salvando...'
        ) : status === 'erro' ? (
          <span className="flex items-center gap-2 text-vinho">
            <CircleAlert aria-hidden="true" size={18} strokeWidth={1.75} />
            {mensagem ?? 'Uma resposta não foi salva.'}
          </span>
        ) : (
          'Cada resposta fica salva assim que você responde.'
        )}
      </p>
      <div className={anterior ? 'grid grid-cols-2 gap-2 sm:flex sm:gap-3' : 'flex'}>
        {anterior ? (
          <button type="button" className="botao-secundario px-3 sm:px-6" disabled={saindo} onClick={() => irPara(anterior.href)}>
            {anterior.rotulo}
          </button>
        ) : null}
        <button
          type="button"
          className={`botao-principal ${anterior ? 'px-3 sm:px-6' : 'w-full sm:w-auto'}`}
          disabled={saindo}
          onClick={() => irPara(proxima.href)}
        >
          {saindo ? 'Salvando...' : status === 'erro' ? 'Tentar de novo e continuar' : proxima.rotulo}
        </button>
      </div>
    </div>
  );
}
