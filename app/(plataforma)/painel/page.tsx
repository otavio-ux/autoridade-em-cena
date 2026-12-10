import Link from 'next/link';
import { CabecalhoDaPagina, Secao } from '@/src/interface/Pagina';
import { BarraDeAprovacao } from '@/src/interface/Painel';
import { contarSituacoes, FONTE_DO_CONTEUDO, podeAprovar, SECOES_DO_CONTEUDO } from '@/src/nucleo/conteudo';
import { fonteDaSessao } from '@/src/servidor/fontes';
import { exigirEquipe } from '@/src/servidor/sessao';

export const metadata = { title: 'Painel de conteúdo' };

function resumoDaContagem({ total, aprovado, aguardando_aprovacao }: ReturnType<typeof contarSituacoes>): string {
  const itens = total === 1 ? '1 item' : `${total} itens`;
  const aguardando = aguardando_aprovacao === 0 ? 'nenhum aguardando aprovação' : `${aguardando_aprovacao} aguardando aprovação`;
  const aprovados = aprovado === 0 ? 'nenhum aprovado ainda' : aprovado === 1 ? '1 aprovado' : `${aprovado} aprovados`;
  return `${itens}: ${aguardando} e ${aprovados}.`;
}

export default async function PainelDeConteudo() {
  const contexto = await exigirEquipe();
  const resumos = await (await fonteDaSessao()).conteudo.resumos();
  const geral = contarSituacoes(resumos);
  const autora = podeAprovar(contexto.perfil.papel);

  return (
    <>
      <CabecalhoDaPagina
        titulo="Painel de conteúdo"
        descricao="O conteúdo da metodologia que a plataforma usa: perguntas, critérios, fichas, comandos e exercícios. Nada chega aos clientes sem a aprovação da Aliny."
      >
        <div className="mt-8 border-l-2 border-vinho py-1 pl-5">
          <p className="font-semibold">{autora ? 'Você aprova o que chega aos clientes.' : 'Você revisa e edita. A aprovação é da Aliny.'}</p>
          <p className="mt-1">
            {autora
              ? 'A equipe pode revisar e editar; cada edição volta para a sua aprovação. Quem tem acesso de teste já vê os itens que aguardam aprovação, com aviso.'
              : 'Cada mudança salva gera uma versão nova no histórico do item e fica aguardando a aprovação da Aliny.'}
          </p>
        </div>
      </CabecalhoDaPagina>

      <Secao id="secoes" titulo="Seções do Documento-Mestre" descricao={resumoDaContagem(geral)} semDivisoria>
        <ul className="mt-8 border-t border-cinza-claro">
          {SECOES_DO_CONTEUDO.map(({ secao, titulo }) => {
            const contagem = contarSituacoes(resumos.filter((item) => item.secao === secao));
            return (
              <li key={secao} className="border-b border-cinza-claro">
                <Link href={`/painel/${secao}`} className="group block py-5">
                  <span className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                    <span className="font-titulo text-[1.25rem] group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4">
                      {titulo}
                    </span>
                    <span className="text-[0.9375rem]">
                      {contagem.aprovado} de {contagem.total} aprovados
                    </span>
                  </span>
                  <span className="mt-3 block">
                    <BarraDeAprovacao aprovados={contagem.aprovado} total={contagem.total} />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
        <p className="mt-6 text-[0.9375rem]">Fonte: {FONTE_DO_CONTEUDO}.</p>
      </Secao>
    </>
  );
}
