import type { Metadata } from 'next';
import Link from 'next/link';
import { AvisoDeAprovacao } from '@/src/interface/AvisoDeAprovacao';
import { BotaoDeImprimir } from '@/src/interface/BotaoDeImprimir';
import { MensagemDeSucesso } from '@/src/interface/Formulario';
import { CabecalhoDaPagina, Secao } from '@/src/interface/Pagina';
import {
  CODIGOS_DE_IDENTIDADE,
  MINIMO_PARA_GERAR,
  NOMES_DAS_ORIGENS,
  NOMES_DAS_ORIGENS_DA_VERSAO,
  PARTES_DA_IDENTIDADE,
  respondidasComTexto,
  respondidasOuPuladas,
} from '@/src/nucleo/dna';
import { paginaDoMenu } from '@/src/nucleo/menu';
import { dataComHora, dataCurta } from '@/src/nucleo/textos';
import { lerDna } from '@/src/servidor/dna';
import { fonteDaSessao } from '@/src/servidor/fontes';
import { exigirPessoa } from '@/src/servidor/sessao';
import { AprovarDna, GerarDna, RestaurarDna } from './Formularios';

const pagina = paginaDoMenu('/dna-de-comunicacao');

export const metadata: Metadata = { title: pagina.titulo };

const AVISOS: Record<string, string> = {
  gerado: 'O seu DNA foi gerado. Revise com calma: ele só vale depois que você aprovar.',
  editado: 'Versão nova salva, em rascunho. Aprove quando estiver de acordo.',
  aprovado: 'DNA aprovado. Esta versão passa a orientar os seus conteúdos e a sua IA pessoal.',
  restaurado: 'Versão restaurada como rascunho. Revise e aprove quando estiver de acordo.',
};

export default async function DnaDeComunicacao({ searchParams }: PageProps<'/dna-de-comunicacao'>) {
  const { perfil } = await exigirPessoa();
  const { aviso } = await searchParams;
  const { conteudo, respostas, versoes, atual, aprovada } = await lerDna();
  const geracoes = await (await fonteDaSessao()).ia.minhasGeracoes(2);
  const restantes = Math.max(0, geracoes.limite - geracoes.usadas);
  const comTexto = respondidasComTexto(respostas);
  const tocadas = respondidasOuPuladas(respostas);
  const primeiraParteIncompleta =
    PARTES_DA_IDENTIDADE.find((parte) => respondidasOuPuladas(respostas, parte.codigos) < parte.codigos.length) ??
    PARTES_DA_IDENTIDADE[0];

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

      {!conteudo.disponivel ? (
        <Secao id="em-preparacao" titulo="Em preparação" semDivisoria>
          <p className="mt-4 max-w-[38rem]">O questionário de identidade está sendo preparado e abre em breve nesta página.</p>
        </Secao>
      ) : (
        <>
          <div className="nao-imprimir">
            <Secao id="questionario" titulo="Questionário de identidade">
              <div className="nao-imprimir mt-4 max-w-[38rem] space-y-3">
                <p>
                  São {CODIGOS_DE_IDENTIDADE.length} perguntas sobre quem você é, o que defende, para quem fala e como fala. Não é
                  um teste de personalidade: as respostas são a matéria-prima do seu DNA. Quando não souber, marque "Não sei
                  ainda".
                </p>
                <p className="font-semibold">
                  {tocadas === 0
                    ? 'Você ainda não começou.'
                    : `${comTexto} de ${CODIGOS_DE_IDENTIDADE.length} respondidas${tocadas > comTexto ? `, ${tocadas - comTexto} marcadas como "não sei ainda"` : ''}.`}
                </p>
              </div>
              <Link
                href={`/dna-de-comunicacao/questionario/${primeiraParteIncompleta.parte}`}
                className="botao-secundario nao-imprimir mt-6"
              >
                {tocadas === 0
                  ? 'Começar o questionário'
                  : tocadas < CODIGOS_DE_IDENTIDADE.length
                    ? 'Continuar o questionário'
                    : 'Revisar as respostas'}
              </Link>
              {!atual ? (
                <div className="nao-imprimir">
                  <GerarDna
                    restantes={restantes}
                    limite={geracoes.limite}
                    jaTem={false}
                    bloqueio={
                      comTexto < MINIMO_PARA_GERAR
                        ? `Responda pelo menos ${MINIMO_PARA_GERAR} perguntas para gerar o DNA. Quanto mais respostas, mais o DNA fica com a sua cara.`
                        : null
                    }
                  />
                </div>
              ) : null}
            </Secao>
          </div>

          {atual ? (
            <>
              <Secao id="seu-dna" titulo={`O DNA de Comunicação${perfil.nome ? ` de ${perfil.nome}` : ''}`}>
                <p className="mt-3">
                  Versão {atual.versao}, {NOMES_DAS_ORIGENS_DA_VERSAO[atual.origem]} em {dataComHora(atual.criadoEm)}.{' '}
                  {atual.situacao === 'aprovado' ? (
                    <span className="font-semibold">Aprovada em {dataCurta(atual.aprovadoEm!)}.</span>
                  ) : (
                    <span className="font-semibold">Rascunho: ainda não aprovado.</span>
                  )}
                </p>
                {aprovada && aprovada.versao !== atual.versao ? (
                  <p className="nao-imprimir mt-2">
                    O DNA que vale hoje é a versão {aprovada.versao}, aprovada em {dataCurta(aprovada.aprovadoEm!)}.
                  </p>
                ) : null}

                <div className="nao-imprimir mt-6 flex flex-wrap gap-3">
                  {atual.situacao !== 'aprovado' ? <AprovarDna versao={atual.versao} /> : null}
                  <Link href="/dna-de-comunicacao/editar" className="botao-secundario">
                    Editar
                  </Link>
                  <a href={`/dna-de-comunicacao/exportar?versao=${atual.versao}`} className="botao-secundario" download>
                    Baixar em Markdown
                  </a>
                  <BotaoDeImprimir />
                </div>

                <div className="mt-10 max-w-[40rem]">
                  <h3 className="text-[1.5rem]">Mensagem central</h3>
                  <p className="mt-3 font-titulo text-[1.375rem] leading-snug">{atual.conteudo.mensagemCentral}</p>
                  <dl className="mt-10 border-t border-cinza-claro">
                    {atual.conteudo.itens.map((item) => (
                      <div key={item.item} className="border-b border-cinza-claro py-5">
                        <dt className="font-titulo text-[1.25rem]">{item.item}</dt>
                        <dd className="mt-2 whitespace-pre-line">{item.texto}</dd>
                        <dd className="mt-2 text-[0.875rem]">
                          <span className={item.origem === 'hipotese' ? 'font-semibold text-vinho' : 'font-semibold'}>
                            {NOMES_DAS_ORIGENS[item.origem]}
                          </span>
                          {item.base ? `: ${item.base}` : ''}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  {atual.conteudo.pendencias.length ? (
                    <>
                      <h3 className="mt-10 text-[1.5rem]">O que falta validar</h3>
                      <ul className="mt-3 list-disc space-y-1 pl-5">
                        {atual.conteudo.pendencias.map((pendencia) => (
                          <li key={pendencia}>{pendencia}</li>
                        ))}
                      </ul>
                    </>
                  ) : null}
                </div>
              </Secao>

              <div className="nao-imprimir">
                <Secao id="nova-versao" titulo="Nova versão com IA">
                  <p className="nao-imprimir mt-4 max-w-[38rem]">
                    Mudou alguma resposta do questionário? Gere uma nova versão. Ela entra como rascunho, e o DNA aprovado
                    continua valendo até você aprovar a nova.
                  </p>
                  <div className="nao-imprimir">
                    <GerarDna
                      restantes={restantes}
                      limite={geracoes.limite}
                      jaTem
                      bloqueio={
                        comTexto < MINIMO_PARA_GERAR
                          ? `Responda pelo menos ${MINIMO_PARA_GERAR} perguntas para gerar o DNA.`
                          : null
                      }
                    />
                  </div>
                </Secao>

                {versoes.length > 1 ? (
                  <Secao id="versoes" titulo="Versões" semDivisoria>
                    <ol className="nao-imprimir mt-6 border-t border-cinza-claro">
                      {versoes.map((versao) => (
                        <li key={versao.versao} className="border-b border-cinza-claro py-4">
                          <p>
                            <span className="font-semibold">Versão {versao.versao}</span>:{' '}
                            {NOMES_DAS_ORIGENS_DA_VERSAO[versao.origem]} em {dataComHora(versao.criadoEm)}
                            {versao.situacao === 'aprovado'
                              ? ', aprovada (é o DNA que vale hoje)'
                              : versao.situacao === 'substituido'
                                ? ', aprovada antes'
                                : ''}
                            .
                          </p>
                          {versao.versao !== atual.versao ? (
                            <RestaurarDna versao={atual.versao} versaoAntiga={versao.versao} />
                          ) : null}
                        </li>
                      ))}
                    </ol>
                  </Secao>
                ) : null}
              </div>
            </>
          ) : null}
        </>
      )}
    </>
  );
}
