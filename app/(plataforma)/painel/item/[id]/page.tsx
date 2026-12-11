import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { MensagemDeSucesso } from '@/src/interface/Formulario';
import { CabecalhoDaPagina, Secao } from '@/src/interface/Pagina';
import { MarcaDaSituacao, VisualizacaoDoConteudo, VoltarPara } from '@/src/interface/Painel';
import { NOMES_DAS_ACOES, NOMES_DOS_ROTULOS, podeAprovar, tituloDaSecao } from '@/src/nucleo/conteudo';
import { montarEditor } from '@/src/nucleo/editor-de-conteudo';
import { dataComHora } from '@/src/nucleo/textos';
import { fonteDaSessao } from '@/src/servidor/fontes';
import { exigirEquipe } from '@/src/servidor/sessao';
import { AcaoDaAutora, EditorDoConteudo, FormularioDeRestauracao } from '../../Formularios';

export const metadata: Metadata = { title: 'Item do painel' };

const AVISOS: Record<string, string> = {
  salvo: 'Mudança salva. O item aguarda a aprovação da Aliny.',
  aprovado: 'Aprovado. O item já vale para os clientes.',
  devolvido: 'Aprovação retirada. O item saiu da vista dos clientes e aguarda aprovação.',
  restaurado: 'Versão restaurada. O item aguarda a aprovação da Aliny.',
};

/** Texto de rodapé dos itens com rótulo editorial especial. */
const CUIDADOS: Partial<Record<string, string>> = {
  exemplo_ficticio: 'Exemplo fictício: nunca aparece para clientes como caso real.',
  pendencia: 'Pendência de validação: depende de decisão ou material da Aliny antes de valer.',
};

export default async function ItemDoPainel({ params, searchParams }: PageProps<'/painel/item/[id]'>) {
  const contexto = await exigirEquipe();
  const { id } = await params;
  const { aviso } = await searchParams;
  const fonte = await fonteDaSessao();
  const item = await fonte.conteudo.item(id);
  if (!item) notFound();
  const historico = await fonte.conteudo.historico(id);
  const autora = podeAprovar(contexto.perfil.papel);
  const aprovacao = item.situacao === 'aprovado' ? historico.find((versao) => versao.acao === 'aprovacao') : undefined;
  const tituloDaSecaoDoItem = tituloDaSecao(item.secao) ?? 'Painel de conteúdo';

  return (
    <>
      <VoltarPara href={`/painel/${item.secao}`}>{tituloDaSecaoDoItem}</VoltarPara>
      <CabecalhoDaPagina titulo={item.titulo}>
        <div className="mt-6 space-y-2">
          <p className="font-semibold">
            <MarcaDaSituacao situacao={item.situacao} />
          </p>
          <p>
            {item.situacao === 'aprovado'
              ? `Clientes veem este item.${aprovacao ? ` Aprovado por ${aprovacao.alteradoPor ?? 'Aliny'} em ${dataComHora(aprovacao.alteradoEm)}.` : ''}`
              : 'Clientes ainda não veem este item. Quem tem acesso de teste vê, com aviso de que aguarda aprovação.'}
          </p>
          <p className="text-[0.9375rem]">
            {NOMES_DOS_ROTULOS[item.rotulo]}. Versão {item.versao}. Código {item.chave}.
          </p>
          {CUIDADOS[item.rotulo] ? <p className="text-[0.9375rem]">{CUIDADOS[item.rotulo]}</p> : null}
        </div>
        {typeof aviso === 'string' && AVISOS[aviso] ? <MensagemDeSucesso>{AVISOS[aviso]}</MensagemDeSucesso> : null}
        {autora ? <AcaoDaAutora key={`${item.id}-${item.versao}`} id={item.id} aprovado={item.situacao === 'aprovado'} /> : null}
      </CabecalhoDaPagina>

      <Secao
        id="editar"
        titulo="Editar"
        descricao="Só os textos mudam. Códigos, dimensões, números e a forma das tabelas ficam fixos, porque o cálculo do Índice e as telas da plataforma dependem deles."
      >
        <EditorDoConteudo
          key={`${item.id}-${item.versao}`}
          id={item.id}
          versao={item.versao}
          titulo={item.titulo}
          nos={montarEditor(item.dados)}
          podeAprovar={autora}
          aprovado={item.situacao === 'aprovado'}
        />
      </Secao>

      <Secao
        id="historico"
        titulo="Histórico"
        descricao="Cada mudança e cada aprovação ficam registradas. Uma versão antiga pode ser restaurada."
        semDivisoria
      >
        <ol className="mt-6 border-t border-cinza-claro">
          {historico.map((versao) => (
            <li key={versao.versao} className="border-b border-cinza-claro py-4">
              <p>
                <span className="font-semibold">Versão {versao.versao}</span>: {NOMES_DAS_ACOES[versao.acao]}
                {versao.alteradoPor ? ` por ${versao.alteradoPor}` : ''} em {dataComHora(versao.alteradoEm)}.
              </p>
              {versao.versao !== item.versao ? (
                <details className="mt-2">
                  <summary className="link cursor-pointer text-[0.9375rem]">Ver esta versão</summary>
                  <div className="mt-4 border-l border-cinza-claro pl-4">
                    <p className="mb-4 font-semibold">{versao.titulo}</p>
                    <VisualizacaoDoConteudo nos={montarEditor(versao.dados)} />
                    <FormularioDeRestauracao id={item.id} versao={item.versao} versaoAntiga={versao.versao} />
                  </div>
                </details>
              ) : (
                <p className="mt-1 text-[0.9375rem]">Versão atual.</p>
              )}
            </li>
          ))}
        </ol>
      </Secao>
    </>
  );
}
