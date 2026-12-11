import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { AvisoDeAprovacao } from '@/src/interface/AvisoDeAprovacao';
import { CabecalhoDaPagina, Secao } from '@/src/interface/Pagina';
import { VoltarPara } from '@/src/interface/Painel';
import { PARTES_DO_DIAGNOSTICO, parteDoDiagnostico } from '@/src/nucleo/conteudo-do-diagnostico';
import { respondidas } from '@/src/nucleo/diagnostico';
import { CODIGOS_DOS_ITENS, ITENS_DA_DIMENSAO, MINIMO_DE_VALIDAS, type Dimensao, type Respostas } from '@/src/nucleo/indice';
import { lerDiagnosticos } from '@/src/servidor/diagnostico';
import { exigirPessoa } from '@/src/servidor/sessao';
import { FormularioDeConclusao } from '../../Formularios';
import { Questionario, type PerguntaDoQuestionario } from '../../Questionario';

export const metadata: Metadata = { title: 'Meu diagnóstico' };

/** Marcas de palco das sete partes: cheia se completa, contorno vinho na atual. */
function ProgressoDasPartes({ atual, completas }: { atual: number; completas: boolean[] }) {
  return (
    <ol className="mt-6 flex max-w-[22rem] justify-between" aria-label="Partes do diagnóstico">
      {PARTES_DO_DIAGNOSTICO.map((parte, indice) => {
        const estilo = completas[indice]
          ? 'border border-vinho bg-vinho'
          : indice === atual
            ? 'border-2 border-vinho bg-marfim'
            : 'border border-cinza bg-marfim';
        return (
          <li key={parte.parte} aria-current={indice === atual ? 'step' : undefined}>
            <span aria-hidden="true" className={`block size-3 rotate-45 ${estilo}`} />
            <span className="sr-only">
              {parte.titulo}
              {completas[indice] ? ', completa' : ''}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function dimensaoCompleta(respostas: Respostas, dimensao: Dimensao) {
  return respondidas(respostas, ITENS_DA_DIMENSAO[dimensao]) === 5;
}

export default async function ParteDoDiagnostico({ params }: PageProps<'/meu-diagnostico/responder/[parte]'>) {
  await exigirPessoa();
  const { parte } = await params;
  const info = parteDoDiagnostico(parte);
  if (!info) notFound();
  const { conteudo, emAndamento } = await lerDiagnosticos();
  if (!emAndamento || !conteudo.disponivel) redirect('/meu-diagnostico');

  const posicao = PARTES_DO_DIAGNOSTICO.findIndex((item) => item.parte === info.parte);
  const respostas = emAndamento.respostas;
  const codigosDeContexto = conteudo.perguntas.map((pergunta) => pergunta.codigo);
  const completas = PARTES_DO_DIAGNOSTICO.map((item) =>
    item.parte === 'contexto'
      ? respondidas(respostas, codigosDeContexto) === codigosDeContexto.length
      : 'dimensao' in item
        ? dimensaoCompleta(respostas, item.dimensao)
        : false,
  );
  const anteriorParte = PARTES_DO_DIAGNOSTICO[posicao - 1];
  const proximaParte = PARTES_DO_DIAGNOSTICO[posicao + 1];
  const anterior = anteriorParte ? { href: `/meu-diagnostico/responder/${anteriorParte.parte}`, rotulo: 'Voltar' } : null;
  const proxima = proximaParte
    ? {
        href: `/meu-diagnostico/responder/${proximaParte.parte}`,
        rotulo: proximaParte.parte === 'revisao' ? 'Revisar e concluir' : 'Continuar',
      }
    : { href: '/meu-diagnostico', rotulo: 'Concluir' };

  let perguntas: PerguntaDoQuestionario[] = [];
  let descricao: string;
  if (info.parte === 'contexto') {
    descricao = 'Estas perguntas ajudam a montar o seu plano. Elas não entram na nota do Índice.';
    perguntas = conteudo.perguntas.map((pergunta) => ({
      tipo: 'contexto',
      codigo: pergunta.codigo,
      pergunta: pergunta.pergunta,
      resposta: pergunta.tipo,
      opcoes: pergunta.opcoes,
      dica: pergunta.dica,
      opcional: pergunta.opcional,
    }));
  } else if ('dimensao' in info) {
    const enunciado = conteudo.escala?.enunciado ?? '';
    descricao = `${enunciado} Se ainda não viveu a situação, marque a última opção: ela não conta como zero.`;
    perguntas = conteudo.itens
      .filter((item) => item.dimensao === info.dimensao)
      .map((item) => ({ tipo: 'item', codigo: item.codigo, texto: item.texto }));
  } else {
    descricao = 'Confira o que falta antes de concluir. Depois de concluído, o diagnóstico fica guardado como está.';
  }

  const iniciais = Object.fromEntries(
    perguntas.flatMap((pergunta) => {
      const valor = respostas[pergunta.codigo];
      return valor === undefined ? [] : [[pergunta.codigo, valor]];
    }),
  );

  return (
    <>
      <VoltarPara href="/meu-diagnostico">Meu diagnóstico</VoltarPara>
      <CabecalhoDaPagina titulo={info.titulo} descricao={descricao}>
        <p className="mt-6 text-[0.9375rem] font-semibold">
          Parte {posicao + 1} de {PARTES_DO_DIAGNOSTICO.length}
        </p>
        <ProgressoDasPartes atual={posicao} completas={completas} />
        {conteudo.emAprovacao ? (
          <div className="mt-8">
            <AvisoDeAprovacao />
          </div>
        ) : null}
      </CabecalhoDaPagina>

      {info.parte === 'revisao' ? (
        <Revisao
          id={emAndamento.id}
          respostas={respostas}
          perguntasSemResposta={conteudo.perguntas.filter(
            (pergunta) => !pergunta.opcional && respondidas(respostas, [pergunta.codigo]) === 0,
          )}
          totalDeContexto={codigosDeContexto.length}
          respondidasDeContexto={respondidas(respostas, codigosDeContexto)}
        />
      ) : (
        <div className="pt-10">
          <Questionario
            key={info.parte}
            id={emAndamento.id}
            perguntas={perguntas}
            escala={conteudo.escala ? { niveis: conteudo.escala.niveis, naoSeAplica: conteudo.escala.naoSeAplica } : null}
            iniciais={iniciais}
            anterior={anterior}
            proxima={proxima}
          />
        </div>
      )}
    </>
  );
}

function Revisao({
  id,
  respostas,
  perguntasSemResposta,
  totalDeContexto,
  respondidasDeContexto,
}: {
  id: string;
  respostas: Respostas;
  perguntasSemResposta: { codigo: string; pergunta: string }[];
  totalDeContexto: number;
  respondidasDeContexto: number;
}) {
  const dimensoes = PARTES_DO_DIAGNOSTICO.filter((parte) => 'dimensao' in parte).map((parte) => {
    const dimensao = (parte as { dimensao: Dimensao }).dimensao;
    const codigos = ITENS_DA_DIMENSAO[dimensao];
    const validas = codigos.filter((codigo) => typeof respostas[codigo] === 'number').length;
    const naoSeAplica = codigos.filter((codigo) => respostas[codigo] === 'na').length;
    return { parte: parte.parte, dimensao, validas, naoSeAplica, semResposta: 5 - validas - naoSeAplica };
  });
  const semNota = dimensoes.filter((dimensao) => dimensao.validas < MINIMO_DE_VALIDAS);
  const provisorio = semNota.length === 0 && dimensoes.some((dimensao) => dimensao.validas < 5);

  return (
    <>
      <Secao id="o-que-falta" titulo="O que você respondeu">
        <ul className="mt-6 border-t border-cinza-claro">
          <li className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-cinza-claro py-4">
            <Link href="/meu-diagnostico/responder/contexto" className="link font-semibold">
              Seu contexto
            </Link>
            <span>
              {respondidasDeContexto} de {totalDeContexto} perguntas
            </span>
          </li>
          {dimensoes.map((dimensao) => (
            <li
              key={dimensao.parte}
              className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-cinza-claro py-4"
            >
              <Link href={`/meu-diagnostico/responder/${dimensao.parte}`} className="link font-semibold">
                {dimensao.dimensao}
              </Link>
              <span>
                {dimensao.validas} de 5 com nota
                {dimensao.naoSeAplica ? `, ${dimensao.naoSeAplica} "não se aplica"` : ''}
                {dimensao.semResposta ? `, ${dimensao.semResposta} sem resposta` : ''}
              </span>
            </li>
          ))}
        </ul>

        {perguntasSemResposta.length ? (
          <div className="mt-8">
            <h3 className="font-texto text-[1rem] font-semibold">Perguntas de contexto sem resposta</h3>
            <p className="mt-1">Elas não mudam a nota, mas deixam o plano de ação mais preciso.</p>
            <ul className="mt-3 list-disc space-y-1 pl-5">
              {perguntasSemResposta.map((pergunta) => (
                <li key={pergunta.codigo}>{pergunta.pergunta}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </Secao>

      <Secao id="concluir" titulo="Concluir o diagnóstico" semDivisoria>
        {semNota.length ? (
          <p className="mt-4 max-w-[38rem]">
            {semNota.map((dimensao) => dimensao.dimensao).join(', ')} ainda {semNota.length === 1 ? 'tem' : 'têm'} menos de{' '}
            {MINIMO_DE_VALIDAS} respostas de 1 a 5. Sem elas, a dimensão fica sem nota e o Índice não é calculado. Você pode
            voltar e responder, ou concluir assim e ver o seu progresso.
          </p>
        ) : provisorio ? (
          <p className="mt-4 max-w-[38rem]">
            Algumas afirmações ficaram sem nota. O Índice sai como provisório, calculado só com as respostas de 1 a 5.
          </p>
        ) : (
          <p className="mt-4 max-w-[38rem]">
            As {CODIGOS_DOS_ITENS.length} afirmações estão respondidas. Ao concluir, você vê o seu Índice e o seu plano de ação.
          </p>
        )}
        <FormularioDeConclusao id={id} />
      </Secao>
    </>
  );
}
