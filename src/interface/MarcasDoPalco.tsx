import type { Jornada } from '../nucleo/jornada';

/**
 * Progresso dos Primeiros passos como as marcas de palco que indicam onde
 * cada pessoa entra em cena: seis losangos numa linha. Cheio em vinho é
 * etapa concluída; contorno vinho é a próxima; cinza é o que vem depois.
 */
export function MarcasDoPalco({ jornada, tamanho = 'normal' }: { jornada: Jornada; tamanho?: 'normal' | 'grande' }) {
  const primeiraPendente = jornada.etapas.findIndex((etapa) => etapa.situacao !== 'concluida');
  const concluidasEmSequencia = primeiraPendente === -1 ? jornada.total : primeiraPendente;
  const fracao = concluidasEmSequencia <= 1 ? 0 : (concluidasEmSequencia - 1) / (jornada.total - 1);
  // Lado do losango e altura do centro dele (2 px de folga em cima).
  const lado = tamanho === 'grande' ? 16 : 12;
  const centro = 2 + lado / 2;

  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={jornada.total}
      aria-valuenow={jornada.concluidas}
      aria-valuetext={`${jornada.concluidas} de ${jornada.total} etapas concluídas`}
      className="relative w-full"
    >
      <div aria-hidden="true" className="absolute right-3 left-3 h-px bg-cinza" style={{ top: centro - 0.5 }} />
      <div
        aria-hidden="true"
        className="absolute left-3 h-0.5 bg-vinho"
        style={{ top: centro - 1, width: `calc((100% - 1.5rem) * ${fracao})` }}
      />
      <ol aria-hidden="true" className="relative flex justify-between">
        {jornada.etapas.map((etapa) => {
          const proxima = jornada.proxima?.numero === etapa.numero;
          const estilo =
            etapa.situacao === 'concluida'
              ? 'border border-vinho bg-vinho'
              : proxima
                ? 'border-2 border-vinho bg-marfim'
                : 'border border-cinza bg-marfim';
          return (
            <li key={etapa.numero} className="flex w-6 flex-col items-center">
              <span className={`mt-0.5 block rotate-45 ${estilo}`} style={{ width: lado, height: lado }} />
              <span className={`mt-3 text-[0.8125rem] leading-none ${proxima ? 'font-semibold text-vinho' : ''}`}>
                {etapa.numero}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
