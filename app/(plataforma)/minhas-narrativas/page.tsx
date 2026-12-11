import type { Metadata } from 'next';
import Link from 'next/link';
import { AvisoDeAprovacao } from '@/src/interface/AvisoDeAprovacao';
import { MensagemDeSucesso } from '@/src/interface/Formulario';
import { CabecalhoDaPagina, Secao } from '@/src/interface/Pagina';
import { paginaDoMenu } from '@/src/nucleo/menu';
import {
  buscarNarrativas,
  CODIGOS_DAS_CATEGORIAS,
  contarPorCategoria,
  lacunasDaNarrativa,
  LIMITE_DE_NARRATIVAS,
  MINIMO_PARA_CONCLUIR,
  NOMES_DAS_SITUACOES_DA_NARRATIVA,
  nomeDaCategoria,
} from '@/src/nucleo/narrativas';
import { lerNarrativas } from '@/src/servidor/narrativas';
import { exigirPessoa } from '@/src/servidor/sessao';
import { ConcluirEtapaDasNarrativas } from './Formularios';

const pagina = paginaDoMenu('/minhas-narrativas');

export const metadata: Metadata = { title: pagina.titulo };

const AVISOS: Record<string, string> = {
  criada: 'História guardada no seu banco.',
  salva: 'Alterações salvas.',
  excluida: 'História excluída.',
  etapa: 'Etapa concluída. O banco continua aberto para novas histórias.',
};

function juntar(itens: readonly string[]): string {
  return itens.length <= 1 ? (itens[0] ?? '') : `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}`;
}

export default async function MinhasNarrativas({ searchParams }: PageProps<'/minhas-narrativas'>) {
  await exigirPessoa();
  const { busca, categoria, aviso } = await searchParams;
  const { conteudo, narrativas, etapaConcluida } = await lerNarrativas();
  const termo = typeof busca === 'string' ? busca.trim().slice(0, 100) : '';
  const filtro = typeof categoria === 'string' && CODIGOS_DAS_CATEGORIAS.includes(categoria) ? categoria : '';
  const encontradas = buscarNarrativas(narrativas, { termo, categoria: filtro });
  const contagem = contarPorCategoria(narrativas);
  const aprovadas = narrativas.filter((narrativa) => narrativa.situacao === 'aprovado_para_publicacao').length;
  const filtrando = Boolean(termo || filtro);

  return (
    <>
      <CabecalhoDaPagina titulo={pagina.titulo} descricao={pagina.descricao}>
        {typeof aviso === 'string' && AVISOS[aviso] ? <MensagemDeSucesso>{AVISOS[aviso]}</MensagemDeSucesso> : null}
        {conteudo.disponivel && conteudo.emAprovacao ? (
          <div className="mt-8">
            <AvisoDeAprovacao />
          </div>
        ) : null}
      </CabecalhoDaPagina>

      {!conteudo.disponivel && !narrativas.length ? (
        <Secao id="em-preparacao" titulo="Em preparação" semDivisoria>
          <p className="mt-4 max-w-[38rem]">
            As categorias e perguntas do banco de narrativas estão sendo preparadas e abrem em breve nesta página.
          </p>
        </Secao>
      ) : (
        <>
          <Secao id="suas-historias" titulo="Suas histórias">
            <div className="mt-4 max-w-[38rem] space-y-3">
              <p>
                Histórias reais viram matéria-prima de conteúdo. Escreva com as suas palavras: a plataforma guarda e organiza, não
                inventa acontecimentos e não envia as suas histórias para inteligência artificial.
              </p>
              <p className="font-semibold">
                {narrativas.length === 0
                  ? 'Você ainda não guardou nenhuma história.'
                  : `${narrativas.length} ${narrativas.length === 1 ? 'história' : 'histórias'}${aprovadas ? `, ${aprovadas} ${aprovadas === 1 ? 'aprovada' : 'aprovadas'} para publicação` : ''}.`}
              </p>
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              {conteudo.disponivel && narrativas.length < LIMITE_DE_NARRATIVAS ? (
                <Link href="/minhas-narrativas/nova" className="botao-principal">
                  Nova história
                </Link>
              ) : null}
              {narrativas.length ? (
                <a href="/minhas-narrativas/exportar" className="botao-secundario" download>
                  Baixar em Markdown
                </a>
              ) : null}
            </div>
            {narrativas.length ? (
              <p className="mt-3 max-w-[38rem] text-[0.9375rem]">
                O arquivo em Markdown serve para você atualizar a sua IA pessoal, se quiser. As pessoas envolvidas ficam fora
                dele.
              </p>
            ) : null}

            {narrativas.length ? (
              <form method="get" role="search" className="mt-10 grid max-w-[40rem] gap-3 sm:grid-cols-[1fr_auto]">
                <div>
                  <label htmlFor="busca" className="rotulo">
                    Buscar nas histórias
                  </label>
                  <input id="busca" name="busca" type="search" maxLength={100} defaultValue={termo} className="campo mt-2" />
                </div>
                <div>
                  <label htmlFor="filtro-categoria" className="rotulo">
                    Categoria
                  </label>
                  <select id="filtro-categoria" name="categoria" defaultValue={filtro} className="campo mt-2">
                    <option value="">Todas</option>
                    {conteudo.categorias.map((item) => (
                      <option key={item.codigo} value={item.codigo}>
                        {item.nome} ({contagem.get(item.codigo) ?? 0})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex gap-3 sm:col-span-2">
                  <button type="submit" className="botao-secundario">
                    Buscar
                  </button>
                  {filtrando ? (
                    <Link href="/minhas-narrativas" className="link self-center">
                      Limpar a busca
                    </Link>
                  ) : null}
                </div>
              </form>
            ) : null}

            {narrativas.length ? (
              <>
                {filtrando ? (
                  <p className="mt-8 font-semibold" aria-live="polite">
                    {encontradas.length === 0
                      ? 'Nenhuma história encontrada.'
                      : `${encontradas.length} ${encontradas.length === 1 ? 'história encontrada' : 'histórias encontradas'}.`}
                  </p>
                ) : null}
                <ul className="mt-6 max-w-[44rem] border-t border-cinza-claro">
                  {encontradas.map((narrativa) => {
                    const lacunas = lacunasDaNarrativa(narrativa.campos);
                    return (
                      <li key={narrativa.id} className="border-b border-cinza-claro py-5">
                        <Link href={`/minhas-narrativas/${narrativa.id}`} className="link font-titulo text-[1.375rem]">
                          {narrativa.titulo}
                        </Link>
                        <p className="mt-1 text-[0.9375rem]">
                          {nomeDaCategoria(conteudo.categorias, narrativa.categoria)}.{' '}
                          <span
                            className={
                              narrativa.situacao === 'aprovado_para_publicacao' ? 'font-semibold text-vinho' : 'font-semibold'
                            }
                          >
                            {NOMES_DAS_SITUACOES_DA_NARRATIVA[narrativa.situacao]}
                          </span>
                          .
                        </p>
                        {narrativa.campos.mensagem ? <p className="mt-2">{narrativa.campos.mensagem}</p> : null}
                        {lacunas.length ? <p className="mt-2 text-[0.9375rem]">Para completar: {juntar(lacunas)}.</p> : null}
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : null}

            {!etapaConcluida ? (
              <div className="mt-10 max-w-[38rem]">
                {narrativas.length >= MINIMO_PARA_CONCLUIR ? (
                  <>
                    <p>
                      Com {narrativas.length} histórias, você já pode concluir esta etapa dos Primeiros passos. O banco continua
                      aberto para novas histórias.
                    </p>
                    <ConcluirEtapaDasNarrativas />
                  </>
                ) : (
                  <p>
                    Com {MINIMO_PARA_CONCLUIR} histórias guardadas, você conclui esta etapa dos Primeiros passos.{' '}
                    {narrativas.length ? `Faltam ${MINIMO_PARA_CONCLUIR - narrativas.length}.` : ''}
                  </p>
                )}
              </div>
            ) : null}
          </Secao>

          {conteudo.disponivel ? (
            <Secao id="categorias" titulo="Categorias e perguntas orientadoras" semDivisoria>
              <p className="mt-4 max-w-[38rem]">
                Não sabe por onde começar? Abra uma categoria, leia as perguntas e escreva a primeira lembrança que vier.
              </p>
              <div className="mt-6 max-w-[44rem] border-t border-cinza-claro">
                {conteudo.categorias.map((item) => {
                  const quantidade = contagem.get(item.codigo) ?? 0;
                  return (
                    <details key={item.codigo} className="border-b border-cinza-claro py-4">
                      <summary className="cursor-pointer">
                        <span className="font-semibold">{item.nome}</span>
                        {quantidade ? ` (${quantidade} ${quantidade === 1 ? 'história' : 'histórias'})` : ''}
                      </summary>
                      <ul className="mt-3 list-disc space-y-1 pl-5">
                        {item.perguntas.map((pergunta) => (
                          <li key={pergunta}>{pergunta}</li>
                        ))}
                      </ul>
                      {narrativas.length < LIMITE_DE_NARRATIVAS ? (
                        <Link href={`/minhas-narrativas/nova?categoria=${item.codigo}`} className="link mt-3 inline-block">
                          Escrever uma história desta categoria
                        </Link>
                      ) : null}
                    </details>
                  );
                })}
              </div>
            </Secao>
          ) : null}
        </>
      )}
    </>
  );
}
