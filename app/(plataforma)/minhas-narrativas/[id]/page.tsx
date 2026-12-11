import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CabecalhoDaPagina, Secao } from '@/src/interface/Pagina';
import { VoltarPara } from '@/src/interface/Painel';
import { nomeDaCategoria, NOMES_DAS_SITUACOES_DA_NARRATIVA } from '@/src/nucleo/narrativas';
import { dataComHora } from '@/src/nucleo/textos';
import { lerNarrativas } from '@/src/servidor/narrativas';
import { exigirPessoa } from '@/src/servidor/sessao';
import { ExcluirNarrativa, FormularioDaNarrativa } from '../Formularios';

export const metadata: Metadata = { title: 'História' };

export default async function Narrativa({ params }: PageProps<'/minhas-narrativas/[id]'>) {
  await exigirPessoa();
  const { id } = await params;
  const { conteudo, narrativas } = await lerNarrativas();
  const narrativa = narrativas.find((item) => item.id === id);
  if (!narrativa) notFound();

  return (
    <>
      <div className="mb-6">
        <VoltarPara href="/minhas-narrativas">Minhas narrativas</VoltarPara>
      </div>
      <CabecalhoDaPagina
        titulo={narrativa.titulo}
        descricao={`${nomeDaCategoria(conteudo.categorias, narrativa.categoria)}. ${NOMES_DAS_SITUACOES_DA_NARRATIVA[narrativa.situacao]}. Última alteração em ${dataComHora(narrativa.atualizadoEm)}.`}
      />
      <FormularioDaNarrativa
        categorias={conteudo.categorias}
        estrutura={conteudo.estrutura}
        exemploFicticio={conteudo.exemploFicticio}
        narrativa={narrativa}
        categoriaInicial={narrativa.categoria}
      />
      <Secao id="excluir" titulo="Excluir história" semDivisoria>
        <ExcluirNarrativa id={narrativa.id} />
      </Secao>
    </>
  );
}
