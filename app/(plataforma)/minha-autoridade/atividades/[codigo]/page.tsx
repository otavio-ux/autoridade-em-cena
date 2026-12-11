import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AvisoDeAprovacao } from '@/src/interface/AvisoDeAprovacao';
import { MensagemDeSucesso } from '@/src/interface/Formulario';
import { CabecalhoDaPagina } from '@/src/interface/Pagina';
import { VoltarPara } from '@/src/interface/Painel';
import { dataCurta } from '@/src/nucleo/textos';
import { lerAutoridade } from '@/src/servidor/autoridade';
import { exigirPessoa } from '@/src/servidor/sessao';
import { RegistroDaAtividade } from '../../Formularios';

export const metadata: Metadata = { title: 'Atividade de autoridade' };

export default async function Atividade({ params, searchParams }: PageProps<'/minha-autoridade/atividades/[codigo]'>) {
  await exigirPessoa();
  const [{ codigo }, { aviso }] = await Promise.all([params, searchParams]);
  const { conteudo, mapa } = await lerAutoridade();
  const atividade = conteudo.atividades.find((item) => item.codigo === codigo);
  if (!atividade) notFound();
  const registro = mapa.atividades[atividade.codigo] ?? null;
  const indice = conteudo.atividades.indexOf(atividade);

  return (
    <>
      <div className="mb-6">
        <VoltarPara href="/minha-autoridade#atividades">Minha autoridade</VoltarPara>
      </div>
      <CabecalhoDaPagina
        titulo={atividade.titulo}
        descricao={`Atividade ${indice + 1} de ${conteudo.atividades.length}. ${atividade.tempo}${atividade.extra ? '. Atividade extra' : ''}.`}
      >
        {aviso === 'salva' ? (
          <MensagemDeSucesso>
            {registro?.feita ? 'Registro salvo. Atividade marcada como feita.' : 'Registro salvo.'}
          </MensagemDeSucesso>
        ) : null}
        {conteudo.emAprovacao ? (
          <div className="mt-8">
            <AvisoDeAprovacao />
          </div>
        ) : null}
      </CabecalhoDaPagina>

      <div className="max-w-[40rem] py-10">
        <h2 className="text-[1.5rem]">Objetivo e passos</h2>
        <p className="mt-3">{atividade.objetivoEPasso}</p>
        {atividade.exemplo ? (
          <>
            <h2 className="mt-8 text-[1.5rem]">Exemplo</h2>
            <p className="mt-3">{atividade.exemplo}</p>
          </>
        ) : null}
        <h2 className="mt-10 text-[1.5rem]">Registro</h2>
        {registro?.feita ? <p className="mt-2 font-semibold">Feita em {dataCurta(registro.em)}.</p> : null}
        <RegistroDaAtividade codigo={atividade.codigo} entrega={atividade.entrega} inicial={registro} />
      </div>
    </>
  );
}
