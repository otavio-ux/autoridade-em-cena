import { Check } from 'lucide-react';
import type { Metadata } from 'next';
import { montarJornada } from '@/src/nucleo/jornada';
import { MarcasDoPalco } from '@/src/interface/MarcasDoPalco';
import { CabecalhoDaPagina } from '@/src/interface/Pagina';
import { AcaoDaEtapa, situacaoDaEtapa } from '@/src/interface/ProximoPasso';
import { fonteDaSessao } from '@/src/servidor/fontes';
import { exigirPessoa } from '@/src/servidor/sessao';

export const metadata: Metadata = { title: 'Primeiros passos' };

/** Jornada de configuração em seis etapas (briefing, seção 7), com o progresso salvo no banco. */
export default async function PrimeirosPassos() {
  await exigirPessoa();
  const fonte = await fonteDaSessao();
  const jornada = montarJornada(await fonte.etapas());

  return (
    <>
      <CabecalhoDaPagina
        titulo="Primeiros passos"
        descricao="Seis etapas para configurar a sua comunicação. Faça no seu ritmo: o que você preencher fica salvo, e você continua de onde parou, em qualquer aparelho."
      >
        <div className="mt-10">
          {jornada.concluidas === 0 ? (
            <p className="text-lg">Nenhuma etapa concluída ainda.</p>
          ) : (
            <p>
              <span className="numeral font-titulo text-[2.5rem] leading-none text-vinho">{jornada.concluidas}</span>
              <span className="ml-2 text-lg">
                de {jornada.total} {jornada.concluidas === 1 ? 'etapa concluída' : 'etapas concluídas'}
              </span>
            </p>
          )}
          <div className="mt-6 max-w-[34rem]">
            <MarcasDoPalco jornada={jornada} tamanho="grande" />
          </div>
        </div>
      </CabecalhoDaPagina>

      <ol aria-label="Etapas da configuração">
        {jornada.etapas.map((etapa) => {
          const proxima = jornada.proxima?.numero === etapa.numero;
          return (
            <li
              key={etapa.numero}
              id={`etapa-${etapa.numero}`}
              className="grid grid-cols-[2.75rem_minmax(0,1fr)] gap-x-4 border-b border-cinza-claro py-9 sm:grid-cols-[4rem_minmax(0,1fr)] sm:gap-x-6"
            >
              <span
                aria-hidden="true"
                className={`numeral font-titulo text-[2.75rem] leading-none sm:text-[3.25rem] ${proxima || etapa.situacao === 'concluida' ? 'text-vinho' : ''}`}
              >
                {etapa.numero}
              </span>
              <div>
                <h2 className="text-[1.5rem] sm:text-[1.75rem]">
                  <span className="sr-only">Etapa {etapa.numero}: </span>
                  {etapa.titulo}
                </h2>
                <p className="mt-2 flex items-center gap-2 text-[0.9375rem] font-semibold">
                  {etapa.situacao === 'concluida' ? (
                    <Check aria-hidden="true" size={16} strokeWidth={2} className="text-vinho" />
                  ) : null}
                  {situacaoDaEtapa(etapa)}
                </p>
                <p className="mt-4">{etapa.acao}</p>
                <p className="mt-2 max-w-[36rem]">
                  <span className="font-semibold">O que você ganha: </span>
                  {etapa.beneficio}
                </p>
                <div className="mt-5">
                  <AcaoDaEtapa etapa={etapa} destaque={proxima} />
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </>
  );
}
