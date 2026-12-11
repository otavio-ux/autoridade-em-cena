import type { Metadata } from 'next';
import { CabecalhoDaPagina } from '@/src/interface/Pagina';
import { VoltarPara } from '@/src/interface/Painel';
import { lerAutoridade } from '@/src/servidor/autoridade';
import { lerDna } from '@/src/servidor/dna';
import { exigirPessoa } from '@/src/servidor/sessao';
import { EditorDoMapa } from '../Formularios';

export const metadata: Metadata = { title: 'Mapa de autoridade' };

export default async function MapaDeAutoridade() {
  await exigirPessoa();
  const [{ mapa }, dna] = await Promise.all([lerAutoridade(), lerDna()]);
  const versaoDoDna = dna.aprovada ?? dna.atual;
  const territoriosDoDna =
    versaoDoDna?.conteudo.itens.find((item) => item.item === 'Territórios de comunicação')?.texto.trim() || null;

  return (
    <>
      <div className="mb-6">
        <VoltarPara href="/minha-autoridade">Minha autoridade</VoltarPara>
      </div>
      <CabecalhoDaPagina
        titulo="Mapa de autoridade"
        descricao="Registre o que já existe nas quatro fontes de autoridade e escolha os seus territórios. Vale escrever pouco: uma linha por ideia."
      />
      <EditorDoMapa inicial={{ fontes: mapa.fontes, territorios: mapa.territorios }} territoriosDoDna={territoriosDoDna} />
    </>
  );
}
