import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { MensagemDeSucesso } from '@/src/interface/Formulario';
import { CabecalhoDaPagina, Secao } from '@/src/interface/Pagina';
import { BarraDeAprovacao, MarcaDaSituacao, VoltarPara } from '@/src/interface/Painel';
import { contarSituacoes, NOMES_DOS_ROTULOS, podeAprovar, tituloDaSecao } from '@/src/nucleo/conteudo';
import { fonteDaSessao } from '@/src/servidor/fontes';
import { exigirEquipe } from '@/src/servidor/sessao';
import { AprovacaoDaSecao } from '../Formularios';

export async function generateMetadata({ params }: PageProps<'/painel/[secao]'>): Promise<Metadata> {
  const { secao } = await params;
  return { title: tituloDaSecao(secao) ?? 'Painel de conteúdo' };
}

export default async function SecaoDoPainel({ params, searchParams }: PageProps<'/painel/[secao]'>) {
  const contexto = await exigirEquipe();
  const { secao } = await params;
  const titulo = tituloDaSecao(secao);
  if (!titulo) notFound();
  const { aprovados } = await searchParams;

  const itens = await (await fonteDaSessao()).conteudo.resumos(secao);
  const contagem = contarSituacoes(itens);
  const autora = podeAprovar(contexto.perfil.papel);
  const quantosAprovados = typeof aprovados === 'string' ? Number(aprovados) : NaN;

  return (
    <>
      <VoltarPara href="/painel">Painel de conteúdo</VoltarPara>
      <CabecalhoDaPagina titulo={titulo}>
        <div className="mt-6 max-w-[30rem]">
          <p className="mb-3 text-[0.9375rem]">
            {contagem.aprovado} de {contagem.total} itens aprovados.
            {contagem.aguardando_aprovacao ? ` ${contagem.aguardando_aprovacao} aguardando aprovação.` : ''}
          </p>
          <BarraDeAprovacao aprovados={contagem.aprovado} total={contagem.total} />
        </div>
        {Number.isInteger(quantosAprovados) && quantosAprovados >= 0 ? (
          <MensagemDeSucesso>
            {quantosAprovados === 1 ? '1 item aprovado.' : `${quantosAprovados} itens aprovados.`}
          </MensagemDeSucesso>
        ) : null}
      </CabecalhoDaPagina>

      {autora && contagem.aguardando_aprovacao > 0 ? (
        <Secao
          id="aprovar-secao"
          titulo="Aprovar a seção"
          descricao="Aprova de uma vez todos os itens que aguardam aprovação nesta seção. Eles passam a valer para os clientes."
        >
          <AprovacaoDaSecao secao={secao} pendentes={contagem.aguardando_aprovacao} />
        </Secao>
      ) : null}

      <Secao id="itens" titulo="Itens" semDivisoria>
        <ol className="mt-6 border-t border-cinza-claro">
          {itens.map((item) => (
            <li key={item.id} className="border-b border-cinza-claro">
              <Link href={`/painel/item/${item.id}`} className="group flex gap-4 py-4">
                <span className="pt-2">
                  <MarcaDaSituacao situacao={item.situacao} comTexto={false} />
                </span>
                <span className="min-w-0">
                  <span className="block font-semibold group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4">
                    {item.titulo}
                  </span>
                  <span className="mt-1 block text-[0.9375rem]">
                    {item.situacao === 'aprovado' ? 'Aprovado' : 'Aguardando aprovação'},{' '}
                    {NOMES_DOS_ROTULOS[item.rotulo].toLowerCase()}, versão {item.versao}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </Secao>
    </>
  );
}
