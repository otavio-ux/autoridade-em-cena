import { Clapperboard, MonitorPlay, Radar, ScrollText, SlidersHorizontal } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { prioridadesDoPlano } from '@/src/nucleo/diagnostico';
import { faixaDoIndice } from '@/src/nucleo/indice';
import { montarJornada } from '@/src/nucleo/jornada';
import { primeiroNome, saudacao } from '@/src/nucleo/textos';
import { MarcasDoPalco } from '@/src/interface/MarcasDoPalco';
import { CabecalhoDaPagina, Secao } from '@/src/interface/Pagina';
import { AcaoDaEtapa } from '@/src/interface/ProximoPasso';
import { RadarDasDimensoes } from '@/src/interface/RadarDasDimensoes';
import { lerDiagnosticos } from '@/src/servidor/diagnostico';
import { fonteDaSessao } from '@/src/servidor/fontes';
import { exigirPessoa } from '@/src/servidor/sessao';

export const metadata: Metadata = { title: 'Visão geral' };

/**
 * Painel principal. Usa só o que já está salvo no banco: nenhuma chamada à IA
 * ao abrir (briefing, seção 8).
 */

const ACOES_DO_ESTUDIO = [
  {
    titulo: 'Explorar temas',
    descricao: 'Ideias a partir dos territórios do seu DNA de Comunicação.',
    caminho: '/radar-de-temas',
    Icone: Radar,
  },
  {
    titulo: 'Preparar um roteiro',
    descricao: 'Abertura, desenvolvimento, fechamento e chamada para ação.',
    caminho: '/meus-roteiros',
    Icone: ScrollText,
  },
  {
    titulo: 'Preparar uma gravação',
    descricao: 'Checklist, direção de performance e teleprompter.',
    caminho: '/preparacao-de-gravacao',
    Icone: Clapperboard,
  },
] as const;

function Indicador({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="border-b border-cinza-claro py-4 first:pt-0 last:border-b-0 last:pb-0">
      <h3 className="font-texto text-[0.9375rem] font-semibold">{titulo}</h3>
      <p className="mt-1">{children}</p>
    </div>
  );
}

export default async function VisaoGeral() {
  const { perfil } = await exigirPessoa();
  const fonte = await fonteDaSessao();
  const [etapas, { conteudo, concluidos }] = await Promise.all([fonte.etapas(), lerDiagnosticos()]);
  const jornada = montarJornada(etapas);
  const nome = primeiroNome(perfil.nome);
  const proxima = jornada.proxima;
  const ultimo = concluidos[0] ?? null;
  const resultado = ultimo?.resultado ?? null;
  const faixa =
    resultado?.indice !== null && resultado?.indice !== undefined ? faixaDoIndice(resultado.indice, conteudo.faixas) : null;
  const prioridade = ultimo ? prioridadesDoPlano(ultimo)[0] : undefined;

  return (
    <>
      <CabecalhoDaPagina
        titulo={`${saudacao(new Date())}${nome ? `, ${nome}` : ''}.`}
        descricao={
          proxima
            ? `Seu próximo passo é a etapa ${proxima.numero} da configuração: ${proxima.titulo.toLowerCase()}.`
            : 'Sua configuração está completa. Agora é aplicar no dia a dia.'
        }
      />

      {proxima ? (
        <Secao id="proximo-passo" titulo="Próximo passo recomendado">
          <p className="mt-5 text-[0.9375rem] font-semibold">
            Etapa {proxima.numero} de {jornada.total}
          </p>
          <h3 className="mt-1 text-[1.375rem]">{proxima.titulo}</h3>
          <p className="mt-3 max-w-[38rem]">
            {proxima.acao} {proxima.beneficio}
          </p>
          <div className="mt-6">
            <AcaoDaEtapa etapa={proxima} destaque />
          </div>
        </Secao>
      ) : null}

      <Secao id="configuracao" titulo="Sua configuração inicial">
        <p className="mt-3">
          {jornada.concluidas === 0
            ? 'Nenhuma etapa concluída ainda.'
            : `${jornada.concluidas} de ${jornada.total} ${jornada.concluidas === 1 ? 'etapa concluída' : 'etapas concluídas'}.`}
        </p>
        <div className="mt-8 max-w-[34rem]">
          <MarcasDoPalco jornada={jornada} />
        </div>
        <p className="mt-8">
          <Link href="/primeiros-passos" className="link">
            Ver os primeiros passos
          </Link>
        </p>
      </Secao>

      <Secao id="desenvolvimento" titulo="Seu desenvolvimento">
        <div className="mt-8 grid items-center gap-10 sm:grid-cols-[minmax(0,17rem)_minmax(0,1fr)]">
          <div className="mx-auto w-full max-w-[17rem] sm:mx-0">
            <RadarDasDimensoes
              notas={
                resultado
                  ? Object.fromEntries(resultado.dimensoes.map((dimensao) => [dimensao.dimensao, dimensao.notaExibida]))
                  : undefined
              }
            />
          </div>
          <div>
            <Indicador titulo="Índice de Comunicação">
              {resultado ? (
                resultado.indice !== null ? (
                  <>
                    <span className="numeral font-semibold">{resultado.indice}</span> de 100
                    {faixa ? `, ${faixa.nome.charAt(0).toLowerCase()}${faixa.nome.slice(1)}` : ''}
                    {resultado.provisorio ? ' (provisório)' : ''}.{' '}
                    <Link href="/meu-diagnostico" className="link">
                      Ver o resultado
                    </Link>
                  </>
                ) : (
                  <>
                    Sem Índice na última aplicação: faltaram respostas em alguma dimensão.{' '}
                    <Link href="/meu-diagnostico" className="link">
                      Ver o diagnóstico
                    </Link>
                  </>
                )
              ) : (
                'Aparece depois do seu diagnóstico, numa escala de 0 a 100, com a nota de cada dimensão.'
              )}
            </Indicador>
            <Indicador titulo="Principal objetivo de desenvolvimento">
              {prioridade
                ? `Desenvolver ${prioridade}, a prioridade do seu plano de ação.`
                : 'Definido no resultado do diagnóstico.'}
            </Indicador>
            <Indicador titulo="Exercício recomendado">Indicado a partir do diagnóstico, no Laboratório de comunicação.</Indicador>
          </div>
        </div>
      </Secao>

      <Secao id="comunicar-hoje" titulo="O que vamos comunicar hoje?">
        <ul className="mt-8 grid border-y border-cinza-claro sm:grid-cols-3">
          {ACOES_DO_ESTUDIO.map(({ titulo, descricao, caminho, Icone }) => (
            <li
              key={caminho}
              className="border-b border-cinza-claro last:border-b-0 sm:border-r sm:border-b-0 sm:pr-5 sm:last:border-r-0 sm:[&:not(:first-child)]:pl-5"
            >
              <Link href={caminho} className="group flex h-full gap-4 py-5 sm:flex-col sm:gap-3 sm:py-6">
                <Icone aria-hidden="true" size={24} strokeWidth={1.5} className="mt-0.5 flex-none text-vinho" />
                <span>
                  <span className="block font-titulo text-[1.25rem] leading-tight group-hover:underline group-hover:underline-offset-4">
                    {titulo}
                  </span>
                  <span className="mt-1.5 block text-[0.9375rem]">{descricao}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <h3 className="mt-10 font-texto text-[0.9375rem] font-semibold">Próximos conteúdos planejados</h3>
        <p className="mt-1">
          Nenhum conteúdo planejado ainda. O que você agendar no{' '}
          <Link href="/calendario-editorial" className="link">
            Calendário editorial
          </Link>{' '}
          aparece aqui.
        </p>
      </Secao>

      <Secao id="atalhos" titulo="Atalhos" semDivisoria>
        <ul className="mt-6 border-t border-cinza-claro">
          <li className="border-b border-cinza-claro">
            <Link href="/configurar-minha-ia" className="group flex items-start gap-4 py-5">
              <SlidersHorizontal aria-hidden="true" size={22} strokeWidth={1.5} className="mt-0.5 flex-none text-vinho" />
              <span>
                <span className="block font-semibold group-hover:underline group-hover:underline-offset-4">
                  Sua IA de Comunicação
                </span>
                <span className="block text-[0.9375rem]">O pacote para configurar a sua IA pessoal no ChatGPT ou no Claude.</span>
              </span>
            </Link>
          </li>
          <li className="border-b border-cinza-claro">
            <Link href="/teleprompter" className="group flex items-start gap-4 py-5">
              <MonitorPlay aria-hidden="true" size={22} strokeWidth={1.5} className="mt-0.5 flex-none text-vinho" />
              <span>
                <span className="block font-semibold group-hover:underline group-hover:underline-offset-4">Teleprompter</span>
                <span className="block text-[0.9375rem]">Grave lendo o seu roteiro, direto no celular.</span>
              </span>
            </Link>
          </li>
        </ul>
      </Secao>
    </>
  );
}
