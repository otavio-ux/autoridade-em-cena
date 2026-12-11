import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { AvisoDeAprovacao } from '@/src/interface/AvisoDeAprovacao';
import { CabecalhoDaPagina, Secao } from '@/src/interface/Pagina';
import { RadarDasDimensoes } from '@/src/interface/RadarDasDimensoes';
import { PARTES_DO_DIAGNOSTICO, type Bloco, type ConteudoDoDiagnostico } from '@/src/nucleo/conteudo-do-diagnostico';
import { conjuntoMudou, prioridadesDoPlano, respondidas, type Diagnostico } from '@/src/nucleo/diagnostico';
import {
  CODIGOS_DOS_ITENS,
  compararResultados,
  faixaDoIndice,
  ITENS_DA_DIMENSAO,
  itensMaisBaixos,
  MINIMO_DE_VALIDAS,
} from '@/src/nucleo/indice';
import { dataCurta, dataPorExtenso } from '@/src/nucleo/textos';
import { lerDiagnosticos } from '@/src/servidor/diagnostico';
import { fonteDaSessao } from '@/src/servidor/fontes';
import { exigirPessoa } from '@/src/servidor/sessao';
import { AjusteDoPlano, BotaoDeComecar, GerarLeitura } from './Formularios';
import { LeituraDaIa } from './LeituraDaIa';

export const metadata: Metadata = { title: 'Meu diagnóstico' };

const DESCRICAO =
  'Um retrato da sua comunicação hoje, com o seu Índice de Comunicação de 0 a 100, a nota de cada dimensão e um plano de ação.';

function lista(itens: readonly string[]): string {
  if (itens.length <= 1) return itens.join('');
  return `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}`;
}

/** A primeira parte ainda incompleta, para continuar de onde parou. */
function parteParaContinuar(diagnostico: Diagnostico, conteudo: ConteudoDoDiagnostico): string {
  const respostas = diagnostico.respostas;
  const obrigatorias = conteudo.perguntas.filter((pergunta) => !pergunta.opcional).map((pergunta) => pergunta.codigo);
  if (respondidas(respostas, obrigatorias) < obrigatorias.length) return 'contexto';
  for (const parte of PARTES_DO_DIAGNOSTICO) {
    if ('dimensao' in parte && respondidas(respostas, ITENS_DA_DIMENSAO[parte.dimensao]) < 5) return parte.parte;
  }
  return 'revisao';
}

function EmAndamento({
  diagnostico,
  conteudo,
  reavaliacao,
}: {
  diagnostico: Diagnostico;
  conteudo: ConteudoDoDiagnostico;
  reavaliacao: boolean;
}) {
  const total = conteudo.perguntas.length + CODIGOS_DOS_ITENS.length;
  const feitas = respondidas(diagnostico.respostas, [
    ...conteudo.perguntas.map((pergunta) => pergunta.codigo),
    ...CODIGOS_DOS_ITENS,
  ]);
  return (
    <div className="border-l-2 border-vinho py-1 pl-5">
      <p className="font-semibold">{reavaliacao ? 'Reavaliação em andamento' : 'Diagnóstico em andamento'}</p>
      <p className="mt-1">
        Você respondeu {feitas} de {total} perguntas. Cada resposta fica salva: continue de onde parou.
      </p>
      <Link href={`/meu-diagnostico/responder/${parteParaContinuar(diagnostico, conteudo)}`} className="botao-principal mt-5">
        Continuar
      </Link>
    </div>
  );
}

function Destaque({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="border-b border-cinza-claro py-4 first:pt-0 last:border-b-0">
      <h4 className="text-[0.9375rem] font-semibold">{titulo}</h4>
      <div className="mt-1">{children}</div>
    </div>
  );
}

export default async function MeuDiagnostico() {
  await exigirPessoa();
  const { conteudo, emAndamento, concluidos } = await lerDiagnosticos();
  const ultimo = concluidos[0] ?? null;

  if (!ultimo) {
    return (
      <>
        <CabecalhoDaPagina titulo="Meu diagnóstico" descricao={DESCRICAO}>
          {conteudo.disponivel && conteudo.emAprovacao ? (
            <div className="mt-8">
              <AvisoDeAprovacao />
            </div>
          ) : null}
        </CabecalhoDaPagina>
        {!conteudo.disponivel ? (
          <Secao id="em-preparacao" titulo="Em preparação" semDivisoria>
            <p className="mt-4 max-w-[38rem]">O diagnóstico está sendo preparado e abre em breve nesta página.</p>
          </Secao>
        ) : emAndamento ? (
          <Secao id="continuar" titulo="Continue de onde parou" semDivisoria>
            <div className="mt-6">
              <EmAndamento diagnostico={emAndamento} conteudo={conteudo} reavaliacao={false} />
            </div>
          </Secao>
        ) : (
          <Secao id="como-funciona" titulo="Como funciona" semDivisoria>
            <div className="mt-5 max-w-[38rem] space-y-4">
              <p>
                São duas partes. Primeiro, {conteudo.perguntas.length} perguntas sobre o seu contexto: o que você faz, para quem e
                o que quer conquistar. Elas orientam o plano e não entram na nota.
              </p>
              <p>
                Depois, {CODIGOS_DOS_ITENS.length} afirmações sobre como você se comunica hoje, nas cinco dimensões: Identidade,
                Narrativa, Performance, Influência e Autoridade. Para cada uma, você indica em que medida consegue fazer aquilo
                nas situações reais. Só essas respostas formam o Índice.
              </p>
              <p>Você pode parar e continuar depois: cada resposta fica salva.</p>
            </div>
            <div className="mt-8">
              <BotaoDeComecar rotulo="Começar o diagnóstico" />
            </div>
          </Secao>
        )}
      </>
    );
  }

  const resultado = ultimo.resultado!;
  const faixaAtual = resultado.indice === null ? null : faixaDoIndice(resultado.indice, conteudo.faixas);
  const nomeDaFaixa = faixaAtual?.nome ?? resultado.faixa?.nome ?? null;
  const prioridades = prioridadesDoPlano(ultimo);
  const manual = ultimo.prioridadesEscolhidas !== null;
  const palcos = ultimo.respostas.D03;
  const meta = ultimo.respostas.D16;
  const textoDoItem = new Map(conteudo.itens.map((item) => [item.codigo, item.texto]));
  const notasExibidas = Object.fromEntries(resultado.dimensoes.map((dimensao) => [dimensao.dimensao, dimensao.notaExibida]));
  const maiorNota = Math.max(...resultado.dimensoes.map((dimensao) => dimensao.nota ?? -1));
  const fortes = resultado.dimensoes.filter((dimensao) => dimensao.nota !== null && dimensao.nota === maiorNota && maiorNota > 0);
  const semNota = resultado.dimensoes.filter((dimensao) => dimensao.nota === null).map((dimensao) => dimensao.dimensao);
  const reavaliarEm = new Date(new Date(ultimo.concluidoEm!).getTime() + 30 * 24 * 60 * 60 * 1000);
  const fonte = await fonteDaSessao();
  const [geracoes, laboratorio] = await Promise.all([
    fonte.ia.minhasGeracoes(1),
    ultimo.interpretacao ? fonte.conteudo.itens({ secao: 'laboratorio', tipos: ['exercicio'] }) : Promise.resolve([]),
  ]);
  const exercicios = new Map(laboratorio.map((item) => [Number(item.dados.numero), String(item.dados.titulo ?? '')]));
  const anterior = concluidos[1] ?? null;
  const comparacao = anterior?.resultado ? compararResultados(anterior.resultado, resultado) : null;
  const podeRefazer = !emAndamento && conteudo.disponivel;
  const convite = conviteDoVideoZero(conteudo.videoZero);

  return (
    <>
      <CabecalhoDaPagina titulo="Meu diagnóstico" descricao={`Resultado da aplicação de ${dataPorExtenso(ultimo.concluidoEm!)}.`}>
        {emAndamento ? (
          <div className="mt-8">
            <EmAndamento diagnostico={emAndamento} conteudo={conteudo} reavaliacao />
          </div>
        ) : null}
        {conteudo.emAprovacao ? (
          <div className="mt-8">
            <AvisoDeAprovacao />
          </div>
        ) : null}
      </CabecalhoDaPagina>

      <Secao id="indice" titulo="Seu Índice de Comunicação">
        {resultado.indice !== null ? (
          <div className="mt-6 flex flex-wrap items-end gap-x-8 gap-y-4">
            <p className="font-titulo leading-none">
              <span className="numeral text-[5rem] sm:text-[6rem]">{resultado.indice}</span>
              <span className="ml-2 font-texto text-[1.0625rem]">de 100</span>
            </p>
            {nomeDaFaixa ? (
              <div className="max-w-[26rem] pb-2">
                <h3 className="text-[1.5rem]">{nomeDaFaixa}</h3>
                {faixaAtual?.significado ? <p className="mt-2">{faixaAtual.significado}</p> : null}
              </div>
            ) : null}
          </div>
        ) : (
          <p className="mt-5 max-w-[38rem]">
            Sem Índice nesta aplicação: {lista(semNota)} {semNota.length === 1 ? 'ficou' : 'ficaram'} com menos de{' '}
            {MINIMO_DE_VALIDAS} respostas de 1 a 5. O Índice só é calculado com as cinco dimensões. Refaça o diagnóstico quando
            tiver vivido mais dessas situações.
          </p>
        )}
        {resultado.indice !== null && resultado.provisorio ? (
          <p className="mt-6 max-w-[38rem]">
            <span className="font-semibold">Índice provisório.</span> {CODIGOS_DOS_ITENS.length - resultado.validas}{' '}
            {CODIGOS_DOS_ITENS.length - resultado.validas === 1 ? 'afirmação ficou' : 'afirmações ficaram'} sem nota de 1 a 5 e
            não {CODIGOS_DOS_ITENS.length - resultado.validas === 1 ? 'entrou' : 'entraram'} na conta (nunca contam como zero).
          </p>
        ) : null}
      </Secao>

      <Secao id="dimensoes" titulo="As cinco dimensões">
        <div className="mt-8 grid items-start gap-10 md:grid-cols-[minmax(0,19rem)_minmax(0,1fr)]">
          <div className="mx-auto w-full max-w-[19rem] md:mx-0">
            <RadarDasDimensoes notas={notasExibidas} />
          </div>
          <dl className="border-t border-cinza-claro">
            {resultado.dimensoes.map((dimensao) => (
              <div key={dimensao.dimensao} className="border-b border-cinza-claro py-4">
                <dt className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <span className="font-titulo text-[1.25rem]">{dimensao.dimensao}</span>
                  <span className="font-semibold">
                    {dimensao.notaExibida === null ? 'Sem nota' : dimensao.notaExibida}
                    {dimensao.parcial ? <span className="font-normal">, parcial (4 de 5 respostas)</span> : null}
                  </span>
                </dt>
                <dd className="mt-1 text-[0.9375rem]">
                  {fortes.some((forte) => forte.dimensao === dimensao.dimensao) ? (
                    <span className="font-semibold">Seu ponto mais forte. </span>
                  ) : null}
                  {conteudo.sinais[dimensao.dimensao] ?? ''}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </Secao>

      {prioridades.length ? (
        <Secao id="plano" titulo="Seu plano de ação">
          <p className="mt-4 max-w-[38rem]">
            {manual
              ? `Você escolheu ${prioridades.length === 1 ? 'esta prioridade' : 'estas prioridades'}.${resultado.plano ? ` A sugestão automática era ${lista(resultado.plano.prioridades)}.` : ''}`
              : resultado.plano?.motivo}
          </p>
          <ol className="mt-8 space-y-8">
            {prioridades.map((dimensao, posicao) => {
              const foco = itensMaisBaixos(ultimo.respostas, dimensao);
              return (
                <li key={dimensao} className="flex gap-5">
                  <span className="numeral font-titulo text-[2.25rem] leading-none text-vinho">{posicao + 1}</span>
                  <div className="min-w-0">
                    <h3 className="text-[1.5rem]">{dimensao}</h3>
                    {conteudo.sinais[dimensao] ? <p className="mt-2">{conteudo.sinais[dimensao]}</p> : null}
                    {foco.length ? (
                      <div className="mt-4">
                        <p className="font-semibold">Para começar, as afirmações em que você se deu a nota mais baixa:</p>
                        <ul className="mt-2 list-disc space-y-1 pl-5">
                          {foco.map((codigo) => (
                            <li key={codigo}>{textoDoItem.get(codigo) ?? codigo}</li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>

          <div className="mt-10 max-w-[38rem]">
            {Array.isArray(palcos) && palcos.length ? (
              <Destaque titulo="Onde aplicar">Nos palcos que você escolheu: {lista(palcos)}.</Destaque>
            ) : null}
            {typeof meta === 'string' ? <Destaque titulo="Sua meta para os próximos 30 a 90 dias">{meta}</Destaque> : null}
            <Destaque titulo="Ritmo sugerido">
              A cada semana: uma habilidade, um exercício, uma aplicação real e uma evidência.
            </Destaque>
            <Destaque titulo="Reavaliação">
              Refaça o diagnóstico em 30 dias, a partir de {dataCurta(reavaliarEm)}, ou depois de um ciclo de prática.
            </Destaque>
          </div>

          <details className="mt-8">
            <summary className="link cursor-pointer">Trocar a prioridade</summary>
            <p className="mt-4 max-w-[38rem]">
              Se a sua meta pede outra habilidade primeiro (por exemplo, a que viabiliza o palco que você quer ocupar agora),
              escolha aqui.
            </p>
            <AjusteDoPlano id={ultimo.id} atuais={prioridades} automatico={!manual} />
          </details>
        </Secao>
      ) : null}

      {prioridades.length ? (
        <Secao
          id="leitura-da-ia"
          titulo="Leitura da sua IA de comunicação"
          descricao="A IA de comunicação da Autoridade em Cena, configurada com o Método PALCO de Aliny Mariano, lê o seu diagnóstico e transforma a prioridade em quatro semanas de prática."
        >
          {ultimo.interpretacao ? (
            <LeituraDaIa
              interpretacao={ultimo.interpretacao}
              geradaEm={ultimo.interpretacaoGeradaEm}
              prioridadeAtual={prioridades[0]!}
              exercicios={exercicios}
            />
          ) : null}
          <GerarLeitura
            id={ultimo.id}
            restantes={Math.max(0, geracoes.limite - geracoes.usadas)}
            limite={geracoes.limite}
            jaTem={ultimo.interpretacao !== null}
          />
        </Secao>
      ) : null}

      <Secao id="como-ler" titulo="Como ler este resultado">
        <div className="mt-4 max-w-[38rem] space-y-3">
          <p>
            O Índice mostra como você percebe a sua comunicação hoje, a partir das suas respostas. É um indicador para orientar o
            treino, não um teste psicológico, nem uma nota sobre o seu valor.
          </p>
          <p>
            Número de seguidores, sotaque, idade, timidez ou aparência não medem competência. Uma pessoa pode ser reservada e
            excelente comunicadora.
          </p>
        </div>
      </Secao>

      {convite ? (
        <Secao id="video-zero" titulo="Vídeo zero (opcional)">
          <div className="mt-4 max-w-[38rem] space-y-3">
            <p>
              {convite.rotulo ? <span className="font-semibold">{convite.rotulo}: </span> : null}
              {convite.pergunta}
            </p>
            <p>
              Guarde no seu aparelho para comparar com o seu treino mais adiante. Sem câmera, vale gravar só o áudio ou escrever o
              texto. A plataforma não recebe o vídeo, e ele não muda o seu Índice.
            </p>
          </div>
        </Secao>
      ) : null}

      {podeRefazer || comparacao || concluidos.length > 1 ? (
        <Secao id="historico" titulo="Reavaliação e histórico" semDivisoria>
          {podeRefazer ? (
            <div className="mt-6">
              <p className="mb-5 max-w-[38rem]">
                Ao refazer, as respostas de contexto vêm preenchidas para você revisar; as afirmações começam em branco.
              </p>
              <BotaoDeComecar rotulo="Refazer o diagnóstico" />
            </div>
          ) : null}

          {comparacao && anterior ? (
            <div className="mt-10">
              <h3 className="text-[1.375rem]">Desde a aplicação de {dataCurta(anterior.concluidoEm!)}</h3>
              {conjuntoMudou(anterior.conteudoUsado, ultimo.conteudoUsado) ? (
                <p className="mt-2 max-w-[38rem]">
                  Algumas afirmações ou a escala mudaram entre as duas aplicações. Compare com cuidado.
                </p>
              ) : null}
              <ul className="mt-4 border-t border-cinza-claro">
                <li className="flex justify-between border-b border-cinza-claro py-3">
                  <span className="font-semibold">Índice</span>
                  <span>{comparacao.indice === null ? 'Sem comparação' : formatarDiferenca(comparacao.indice)}</span>
                </li>
                {comparacao.dimensoes.map((item) => (
                  <li key={item.dimensao} className="flex justify-between border-b border-cinza-claro py-3">
                    <span>{item.dimensao}</span>
                    <span>{item.diferenca === null ? 'Sem comparação' : formatarDiferenca(item.diferenca)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {concluidos.length > 1 ? (
            <div className="mt-10">
              <h3 className="text-[1.375rem]">Aplicações</h3>
              <ol className="mt-4 border-t border-cinza-claro">
                {concluidos.map((diagnostico) => (
                  <li key={diagnostico.id} className="flex flex-wrap justify-between gap-x-6 border-b border-cinza-claro py-3">
                    <span>{dataCurta(diagnostico.concluidoEm!)}</span>
                    <span>
                      {diagnostico.resultado?.indice === null || diagnostico.resultado === null
                        ? 'Sem Índice'
                        : `Índice ${diagnostico.resultado.indice}${diagnostico.resultado.provisorio ? ', provisório' : ''}`}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          ) : null}
        </Secao>
      ) : null}
    </>
  );
}

/**
 * O convite do vídeo zero: o rótulo e a pergunta do Documento-Mestre; o
 * resto do texto de lá é orientação para a plataforma, não para a pessoa.
 */
function conviteDoVideoZero(blocos: readonly Bloco[]): { rotulo: string | null; pergunta: string } | null {
  const bloco = blocos.find((item) => item.texto);
  if (!bloco?.texto) return null;
  const fim = bloco.texto.indexOf('?');
  const pergunta = fim >= 0 ? bloco.texto.slice(0, fim + 1) : bloco.texto;
  return { rotulo: bloco.rotulo ?? null, pergunta: pergunta.charAt(0).toUpperCase() + pergunta.slice(1) };
}

function formatarDiferenca(valor: number): string {
  if (valor === 0) return 'Igual';
  return valor > 0 ? `${valor} pontos a mais` : `${Math.abs(valor)} pontos a menos`;
}
