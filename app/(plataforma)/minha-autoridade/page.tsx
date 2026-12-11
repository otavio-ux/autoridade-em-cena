import type { Metadata } from 'next';
import Link from 'next/link';
import { AvisoDeAprovacao } from '@/src/interface/AvisoDeAprovacao';
import { BotaoDeImprimir } from '@/src/interface/BotaoDeImprimir';
import { MensagemDeSucesso } from '@/src/interface/Formulario';
import { CabecalhoDaPagina, Secao } from '@/src/interface/Pagina';
import { acoesDoPlano, faltasDoMapa, FONTES, juntarFaltas, NOMES_DAS_FONTES, NOMES_DOS_FORMATOS } from '@/src/nucleo/autoridade';
import { paginaDoMenu } from '@/src/nucleo/menu';
import { dataComHora, dataCurta } from '@/src/nucleo/textos';
import { lerAutoridade } from '@/src/servidor/autoridade';
import { fonteDaSessao } from '@/src/servidor/fontes';
import { exigirPessoa } from '@/src/servidor/sessao';
import { ConcluirEtapaDaAutoridade, GerarPlano, MarcarAcao } from './Formularios';

const pagina = paginaDoMenu('/minha-autoridade');

export const metadata: Metadata = { title: pagina.titulo };

const AVISOS: Record<string, string> = {
  mapa: 'Mapa salvo.',
  plano: 'O seu plano foi gerado. Revise, ajuste o que não tiver a sua cara e marque as ações conforme fizer.',
  'plano-editado': 'Plano salvo.',
  etapa: 'Etapa concluída. O mapa, o plano e as atividades continuam abertos.',
};

export default async function MinhaAutoridade({ searchParams }: PageProps<'/minha-autoridade'>) {
  const { perfil } = await exigirPessoa();
  const { aviso } = await searchParams;
  const { conteudo, mapa, etapaConcluida } = await lerAutoridade();
  const geracoes = await (await fonteDaSessao()).ia.minhasGeracoes(4);
  const restantes = Math.max(0, geracoes.limite - geracoes.usadas);
  const faltas = faltasDoMapa(mapa);
  const vazio = FONTES.every((fonte) => mapa.fontes[fonte].length === 0) && mapa.territorios.length === 0;
  const tituloDaAtividade = new Map(conteudo.atividades.map((atividade) => [atividade.codigo, atividade.titulo]));
  const feitas = conteudo.atividades.filter((atividade) => mapa.atividades[atividade.codigo]?.feita).length;
  const plano = mapa.plano;
  const progresso = plano ? acoesDoPlano(plano) : null;

  return (
    <>
      <CabecalhoDaPagina titulo={pagina.titulo} descricao={pagina.descricao}>
        {typeof aviso === 'string' && AVISOS[aviso] ? (
          <div className="nao-imprimir">
            <MensagemDeSucesso>{AVISOS[aviso]}</MensagemDeSucesso>
          </div>
        ) : null}
        {conteudo.disponivel && conteudo.emAprovacao ? (
          <div className="nao-imprimir mt-8">
            <AvisoDeAprovacao />
          </div>
        ) : null}
      </CabecalhoDaPagina>

      <div className="nao-imprimir">
        <Secao id="mapa" titulo="Mapa de autoridade">
          <p className="mt-4 max-w-[38rem]">
            Autoridade vem do que você sabe, do que já viveu, do que pensa e do que pode mostrar. Registre o que já existe, com as
            suas palavras, sem exagero e sem expor o que você não quer.
          </p>
          {vazio ? (
            <>
              <p className="mt-4 font-semibold">Você ainda não preencheu o mapa.</p>
              <Link href="/minha-autoridade/mapa" className="botao-principal mt-6">
                Preencher o mapa
              </Link>
            </>
          ) : (
            <>
              <div className="mt-8 grid max-w-[52rem] gap-x-10 gap-y-8 sm:grid-cols-2">
                {FONTES.map((fonte) => (
                  <div key={fonte}>
                    <h3 className="text-[1.375rem]">{NOMES_DAS_FONTES[fonte]}</h3>
                    {mapa.fontes[fonte].length ? (
                      <ul className="mt-2 space-y-2">
                        {mapa.fontes[fonte].map((entrada, indice) => (
                          <li key={indice}>
                            {entrada.texto}
                            {entrada.demonstravel ? (
                              <span className="block text-[0.875rem] font-semibold text-vinho">Posso demonstrar</span>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-2 text-[0.9375rem]">Nada registrado ainda.</p>
                    )}
                  </div>
                ))}
              </div>
              <h3 className="mt-8 text-[1.375rem]">Territórios</h3>
              {mapa.territorios.length ? (
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  {mapa.territorios.map((territorio) => (
                    <li key={territorio}>{territorio}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-[0.9375rem]">Nenhum ainda.</p>
              )}
              <Link href="/minha-autoridade/mapa" className="botao-secundario mt-6">
                Editar o mapa
              </Link>
            </>
          )}
          {!etapaConcluida ? (
            <div className="mt-8 max-w-[38rem]">
              {faltas.length ? (
                <p>Para concluir esta etapa e gerar o seu plano, falta no mapa: {juntarFaltas(faltas)}.</p>
              ) : (
                <>
                  <p>O mapa tem o mínimo para concluir esta etapa dos Primeiros passos.</p>
                  <ConcluirEtapaDaAutoridade />
                </>
              )}
            </div>
          ) : null}
        </Secao>
      </div>

      <Secao id="plano" titulo={`Plano inicial de autoridade${perfil.nome ? ` de ${perfil.nome}` : ''}`}>
        {!plano ? (
          <div className="nao-imprimir">
            <p className="mt-4 max-w-[38rem]">
              Com o mapa preenchido, a IA de comunicação monta um plano de quatro semanas com ações pequenas, a partir do que você
              registrou, do seu DNA de Comunicação e do seu diagnóstico. Você revisa, edita e marca o que fez.
            </p>
            <GerarPlano
              restantes={restantes}
              limite={geracoes.limite}
              jaTem={false}
              bloqueio={faltas.length ? `Para gerar o plano, falta no mapa: ${juntarFaltas(faltas)}.` : null}
            />
          </div>
        ) : (
          <>
            <p className="mt-3">
              Gerado em {dataComHora(mapa.planoGeradoEm ?? mapa.atualizadoEm ?? new Date().toISOString())}.{' '}
              <span className="font-semibold">
                {progresso!.feitas} de {progresso!.total} {progresso!.total === 1 ? 'ação feita' : 'ações feitas'}.
              </span>
            </p>
            <div className="nao-imprimir mt-6 flex flex-wrap gap-3">
              <Link href="/minha-autoridade/plano" className="botao-secundario">
                Editar o plano
              </Link>
              <a href="/minha-autoridade/exportar" className="botao-secundario" download>
                Baixar em Markdown
              </a>
              <BotaoDeImprimir />
            </div>

            <div className="mt-10 max-w-[42rem]">
              <h3 className="text-[1.5rem]">Associação central</h3>
              <p className="mt-3 font-titulo text-[1.375rem] leading-snug">{plano.associacaoCentral}</p>

              {plano.territorios.length ? (
                <dl className="mt-8 space-y-4">
                  {plano.territorios.map((item) => (
                    <div key={item.territorio}>
                      <dt className="font-semibold">{item.territorio}</dt>
                      <dd className="mt-1">{item.porque}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}

              {plano.semanas.map((semana, indice) => (
                <section key={semana.semana} aria-labelledby={`semana-${semana.semana}`} className="mt-12">
                  <h3 id={`semana-${semana.semana}`} className="text-[1.5rem]">
                    Semana {semana.semana}: {semana.foco}
                  </h3>
                  <ol className="mt-4 border-t border-cinza-claro">
                    {semana.acoes.map((acao, posicao) => (
                      <li key={posicao} className="border-b border-cinza-claro py-5">
                        <p>{acao.acao}</p>
                        <p className="mt-2 text-[0.9375rem]">
                          {NOMES_DAS_FONTES[acao.fonte]}, em formato de {NOMES_DOS_FORMATOS[acao.formato].toLowerCase()}.
                          Registro: {acao.entrega}
                        </p>
                        {acao.atividade && tituloDaAtividade.has(acao.atividade) ? (
                          <p className="mt-1 text-[0.9375rem]">
                            Atividade:{' '}
                            <Link href={`/minha-autoridade/atividades/${acao.atividade}`} className="link">
                              {tituloDaAtividade.get(acao.atividade)}
                            </Link>
                          </p>
                        ) : null}
                        <MarcarAcao versao={mapa.planoVersao} semana={indice} acao={posicao} feita={acao.feita} />
                      </li>
                    ))}
                  </ol>
                </section>
              ))}

              {plano.provasQueFaltam.length ? (
                <>
                  <h3 className="mt-12 text-[1.5rem]">Provas que faltam</h3>
                  <ul className="mt-3 list-disc space-y-1 pl-5">
                    {plano.provasQueFaltam.map((prova) => (
                      <li key={prova}>{prova}</li>
                    ))}
                  </ul>
                </>
              ) : null}
              {plano.cuidados.length ? (
                <>
                  <h3 className="mt-10 text-[1.5rem]">Cuidados</h3>
                  <ul className="mt-3 list-disc space-y-1 pl-5">
                    {plano.cuidados.map((cuidado) => (
                      <li key={cuidado}>{cuidado}</li>
                    ))}
                  </ul>
                </>
              ) : null}
            </div>

            <div className="nao-imprimir mt-12 max-w-[38rem]">
              <h3 className="text-[1.375rem]">Plano novo com IA</h3>
              <p className="mt-2">
                Mudou o mapa ou o DNA? Gere um plano novo. Ele substitui este, inclusive as edições e as ações marcadas.
              </p>
              <GerarPlano
                restantes={restantes}
                limite={geracoes.limite}
                jaTem
                bloqueio={faltas.length ? `Para gerar o plano, falta no mapa: ${juntarFaltas(faltas)}.` : null}
              />
            </div>
          </>
        )}
      </Secao>

      <div className="nao-imprimir">
        <Secao id="atividades" titulo="Atividades práticas" semDivisoria>
          {!conteudo.atividades.length ? (
            <p className="mt-4 max-w-[38rem]">As atividades práticas estão sendo preparadas e abrem em breve nesta página.</p>
          ) : (
            <>
              <p className="mt-4 max-w-[38rem]">
                Exercícios curtos para transformar as quatro fontes em ações. Faça no seu ritmo e registre o que fez.{' '}
                <span className="font-semibold">
                  {feitas} de {conteudo.atividades.length} feitas.
                </span>
              </p>
              <ul className="mt-6 max-w-[44rem] border-t border-cinza-claro">
                {conteudo.atividades.map((atividade) => {
                  const registro = mapa.atividades[atividade.codigo];
                  return (
                    <li key={atividade.codigo} className="flex items-start gap-4 border-b border-cinza-claro py-4">
                      <span
                        aria-hidden="true"
                        className={`mt-2 block size-3 flex-none rotate-45 border ${registro?.feita ? 'border-vinho bg-vinho' : 'border-cinza bg-marfim'}`}
                      />
                      <div>
                        <Link href={`/minha-autoridade/atividades/${atividade.codigo}`} className="link font-semibold">
                          {atividade.titulo}
                        </Link>
                        <p className="mt-1 text-[0.9375rem]">
                          {atividade.tempo}
                          {atividade.extra ? '. Atividade extra' : ''}.{' '}
                          {registro?.feita ? `Feita em ${dataCurta(registro.em)}.` : 'Ainda não feita.'}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </Secao>
      </div>
    </>
  );
}
