import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { AvisoDeAprovacao } from '@/src/interface/AvisoDeAprovacao';
import { CabecalhoDaPagina } from '@/src/interface/Pagina';
import { VoltarPara } from '@/src/interface/Painel';
import { PARTES_DA_IDENTIDADE, respondidasOuPuladas } from '@/src/nucleo/dna';
import { lerDna } from '@/src/servidor/dna';
import { exigirPessoa } from '@/src/servidor/sessao';
import { QuestionarioDeIdentidade } from '../../Formularios';

export const metadata: Metadata = { title: 'Questionário de identidade' };

export default async function ParteDoQuestionarioDeIdentidade({ params }: PageProps<'/dna-de-comunicacao/questionario/[parte]'>) {
  await exigirPessoa();
  const { parte } = await params;
  const posicao = PARTES_DA_IDENTIDADE.findIndex((item) => item.parte === parte);
  const info = PARTES_DA_IDENTIDADE[posicao];
  if (!info) notFound();
  const { conteudo, respostas } = await lerDna();
  if (!conteudo.disponivel) redirect('/dna-de-comunicacao');

  const perguntas = conteudo.perguntas.filter((pergunta) => (info.codigos as readonly string[]).includes(pergunta.codigo));
  const iniciais = Object.fromEntries(
    info.codigos.flatMap((codigo) => (respostas[codigo] ? [[codigo, respostas[codigo]!]] : [])),
  );
  const anterior = PARTES_DA_IDENTIDADE[posicao - 1];
  const proxima = PARTES_DA_IDENTIDADE[posicao + 1];

  return (
    <>
      <VoltarPara href="/dna-de-comunicacao">DNA de Comunicação</VoltarPara>
      <CabecalhoDaPagina
        titulo={info.titulo}
        descricao="Responda com as suas palavras, como se explicasse a alguém de confiança. Exemplos concretos valem mais do que adjetivos."
      >
        <p className="mt-6 text-[0.9375rem] font-semibold">
          Parte {posicao + 1} de {PARTES_DA_IDENTIDADE.length}
        </p>
        <ol className="mt-4 flex max-w-[8rem] justify-between" aria-label="Partes do questionário">
          {PARTES_DA_IDENTIDADE.map((item, indice) => {
            const completa = respondidasOuPuladas(respostas, item.codigos) === item.codigos.length;
            const estilo = completa
              ? 'border border-vinho bg-vinho'
              : indice === posicao
                ? 'border-2 border-vinho bg-marfim'
                : 'border border-cinza bg-marfim';
            return (
              <li key={item.parte} aria-current={indice === posicao ? 'step' : undefined}>
                <span aria-hidden="true" className={`block size-3 rotate-45 ${estilo}`} />
                <span className="sr-only">
                  {item.titulo}
                  {completa ? ', completa' : ''}
                </span>
              </li>
            );
          })}
        </ol>
        {conteudo.emAprovacao ? (
          <div className="mt-8">
            <AvisoDeAprovacao />
          </div>
        ) : null}
      </CabecalhoDaPagina>
      <div className="pt-10">
        <QuestionarioDeIdentidade
          key={info.parte}
          perguntas={perguntas}
          iniciais={iniciais}
          anterior={anterior ? { href: `/dna-de-comunicacao/questionario/${anterior.parte}`, rotulo: 'Voltar' } : null}
          proxima={
            proxima
              ? { href: `/dna-de-comunicacao/questionario/${proxima.parte}`, rotulo: 'Continuar' }
              : { href: '/dna-de-comunicacao', rotulo: 'Concluir o questionário' }
          }
        />
      </div>
    </>
  );
}
