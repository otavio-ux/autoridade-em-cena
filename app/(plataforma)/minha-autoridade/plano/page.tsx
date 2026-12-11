import type { Metadata } from 'next';
import Link from 'next/link';
import { CabecalhoDaPagina } from '@/src/interface/Pagina';
import { VoltarPara } from '@/src/interface/Painel';
import { lerAutoridade } from '@/src/servidor/autoridade';
import { exigirPessoa } from '@/src/servidor/sessao';
import { EditorDoPlano } from '../Formularios';

export const metadata: Metadata = { title: 'Editar o plano de autoridade' };

export default async function EditarPlano() {
  await exigirPessoa();
  const { mapa } = await lerAutoridade();

  return (
    <>
      <div className="mb-6">
        <VoltarPara href="/minha-autoridade#plano">Minha autoridade</VoltarPara>
      </div>
      <CabecalhoDaPagina
        titulo="Editar o plano"
        descricao="Ajuste o que não tiver a sua cara. As ações marcadas como feitas continuam marcadas."
      />
      {mapa.plano ? (
        <EditorDoPlano versao={mapa.planoVersao} plano={mapa.plano} />
      ) : (
        <p className="mt-8 max-w-[38rem]">
          Você ainda não tem um plano.{' '}
          <Link href="/minha-autoridade#plano" className="link">
            Gere o plano em Minha autoridade
          </Link>
          .
        </p>
      )}
    </>
  );
}
