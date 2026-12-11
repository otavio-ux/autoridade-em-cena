import type { InterpretacaoSalva } from '@/src/nucleo/interpretacao/esquema';
import { dataComHora } from '@/src/nucleo/textos';

/** A leitura do diagnóstico gerada pela IA, como foi salva. */
export function LeituraDaIa({
  interpretacao,
  geradaEm,
  prioridadeAtual,
  exercicios,
}: {
  interpretacao: InterpretacaoSalva;
  geradaEm: string | null;
  prioridadeAtual: string;
  exercicios: ReadonlyMap<number, string>;
}) {
  const leitura = interpretacao.conteudo;
  return (
    <div className="mt-8 max-w-[40rem]">
      {interpretacao.prioridades[0] !== prioridadeAtual ? (
        <p className="mb-6 border-l-2 border-vinho py-1 pl-5">
          Esta leitura foi gerada quando a sua prioridade era {interpretacao.prioridades[0]}. Gere uma nova para seguir a
          prioridade atual.
        </p>
      ) : null}

      <div className="space-y-3">
        {leitura.leitura
          .split(/\n\s*\n/)
          .filter(Boolean)
          .map((paragrafo, indice) => (
            <p key={indice}>{paragrafo}</p>
          ))}
      </div>

      <h3 className="mt-10 text-[1.375rem]">Pontos fortes</h3>
      <ul className="mt-3 space-y-3">
        {leitura.pontosFortes.map((forte) => (
          <li key={forte.dimensao}>
            <span className="font-semibold">{forte.dimensao}. </span>
            {forte.comoAproveitar}
          </li>
        ))}
      </ul>

      <h3 className="mt-10 text-[1.375rem]">Por que {leitura.prioridade.dimensao} primeiro</h3>
      <p className="mt-3">{leitura.prioridade.porque}</p>
      <p className="mt-3">{leitura.prioridade.ligacaoComOPalco}</p>
      {leitura.sugestaoDeAjuste ? (
        <p className="mt-4 border-l-2 border-vinho py-1 pl-5">
          <span className="font-semibold">Vale considerar começar por {leitura.sugestaoDeAjuste.dimensao}. </span>
          {leitura.sugestaoDeAjuste.motivo} Se fizer sentido para você, use "Trocar a prioridade" no plano de ação.
        </p>
      ) : null}

      <h3 className="mt-10 text-[1.375rem]">Quatro semanas de prática</h3>
      <ol className="mt-4 border-t border-cinza-claro">
        {leitura.semanas.map((semana) => (
          <li key={semana.semana} className="border-b border-cinza-claro py-5">
            <p className="font-titulo text-[1.25rem]">
              Semana {semana.semana}: {semana.habilidade}
            </p>
            <dl className="mt-3 space-y-2">
              <div>
                <dt className="inline font-semibold">Exercício: </dt>
                <dd className="inline">
                  {semana.exercicio}
                  {semana.exercicioDoLaboratorio !== null && exercicios.get(semana.exercicioDoLaboratorio)
                    ? ` (Laboratório, exercício ${semana.exercicioDoLaboratorio}: ${exercicios.get(semana.exercicioDoLaboratorio)})`
                    : ''}
                </dd>
              </div>
              <div>
                <dt className="inline font-semibold">Aplicação real: </dt>
                <dd className="inline">{semana.aplicacaoReal}</dd>
              </div>
              <div>
                <dt className="inline font-semibold">Evidência: </dt>
                <dd className="inline">{semana.evidencia}</dd>
              </div>
            </dl>
          </li>
        ))}
      </ol>

      {leitura.perguntasParaRefinar.length ? (
        <>
          <h3 className="mt-10 text-[1.375rem]">Para personalizar mais</h3>
          <ul className="mt-3 list-disc space-y-1 pl-5">
            {leitura.perguntasParaRefinar.map((pergunta) => (
              <li key={pergunta}>{pergunta}</li>
            ))}
          </ul>
        </>
      ) : null}

      <p className="mt-8 text-[0.9375rem]">
        Gerada {geradaEm ? `em ${dataComHora(geradaEm)} ` : ''}pela IA de comunicação da Autoridade em Cena. É uma orientação de
        treino, não uma avaliação profissional.
      </p>
    </div>
  );
}
