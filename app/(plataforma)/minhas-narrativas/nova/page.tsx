import type { Metadata } from 'next';
import { AvisoDeAprovacao } from '@/src/interface/AvisoDeAprovacao';
import { CabecalhoDaPagina } from '@/src/interface/Pagina';
import { VoltarPara } from '@/src/interface/Painel';
import { CODIGOS_DAS_CATEGORIAS, LIMITE_DE_NARRATIVAS } from '@/src/nucleo/narrativas';
import { lerNarrativas } from '@/src/servidor/narrativas';
import { exigirPessoa } from '@/src/servidor/sessao';
import { FormularioDaNarrativa } from '../Formularios';

export const metadata: Metadata = { title: 'Nova história' };

export default async function NovaNarrativa({ searchParams }: PageProps<'/minhas-narrativas/nova'>) {
  await exigirPessoa();
  const { categoria } = await searchParams;
  const { conteudo, narrativas } = await lerNarrativas();
  const inicial = typeof categoria === 'string' && CODIGOS_DAS_CATEGORIAS.includes(categoria) ? categoria : '';

  return (
    <>
      <div className="mb-6">
        <VoltarPara href="/minhas-narrativas">Minhas narrativas</VoltarPara>
      </div>
      <CabecalhoDaPagina
        titulo="Nova história"
        descricao="Conte do jeito que aconteceu. Os campos em branco podem ser completados depois."
      >
        {conteudo.disponivel && conteudo.emAprovacao ? (
          <div className="mt-8">
            <AvisoDeAprovacao />
          </div>
        ) : null}
      </CabecalhoDaPagina>
      {!conteudo.disponivel ? (
        <p className="mt-8 max-w-[38rem]">As categorias do banco de narrativas estão sendo preparadas. Volte em breve.</p>
      ) : narrativas.length >= LIMITE_DE_NARRATIVAS ? (
        <p className="mt-8 max-w-[38rem]">
          O banco chegou ao limite de {LIMITE_DE_NARRATIVAS} histórias. Exclua ou junte histórias antigas para cadastrar novas.
        </p>
      ) : (
        <FormularioDaNarrativa
          categorias={conteudo.categorias}
          estrutura={conteudo.estrutura}
          exemploFicticio={conteudo.exemploFicticio}
          narrativa={null}
          categoriaInicial={inicial}
        />
      )}
    </>
  );
}
