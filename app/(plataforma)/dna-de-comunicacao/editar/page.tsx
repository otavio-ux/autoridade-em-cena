import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { CabecalhoDaPagina } from '@/src/interface/Pagina';
import { VoltarPara } from '@/src/interface/Painel';
import { lerDna } from '@/src/servidor/dna';
import { exigirPessoa } from '@/src/servidor/sessao';
import { EditorDoDna } from '../Formularios';

export const metadata: Metadata = { title: 'Editar o DNA de Comunicação' };

export default async function EditarDna() {
  await exigirPessoa();
  const { atual } = await lerDna();
  if (!atual) redirect('/dna-de-comunicacao');
  return (
    <>
      <VoltarPara href="/dna-de-comunicacao">DNA de Comunicação</VoltarPara>
      <CabecalhoDaPagina
        titulo="Editar o DNA"
        descricao={`Você está editando a versão ${atual.versao}. Os itens que você reescrever passam a aparecer como escritos por você.`}
      />
      <EditorDoDna key={atual.versao} versao={atual.versao} conteudo={atual.conteudo} />
    </>
  );
}
