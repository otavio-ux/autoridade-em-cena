import { dnaEmMarkdown } from '@/src/nucleo/dna';
import { dataDoArquivo } from '@/src/nucleo/textos';
import { fonteDaSessao } from '@/src/servidor/fontes';
import { lerContexto } from '@/src/servidor/sessao';

/** O DNA em Markdown: a versão pedida, ou a aprovada, ou a mais recente. Só da própria pessoa. */
export async function GET(pedido: Request): Promise<Response> {
  const contexto = await lerContexto();
  if (!contexto) return new Response('Entre na plataforma para baixar o seu DNA.', { status: 401 });
  if (!contexto.acesso) return new Response('O seu acesso não está ativo.', { status: 403 });

  let versoes;
  try {
    versoes = await (await fonteDaSessao()).dna.versoes();
  } catch {
    return new Response('Não conseguimos montar o arquivo agora. Tente de novo em alguns minutos.', { status: 503 });
  }
  const pedida = Number(new URL(pedido.url).searchParams.get('versao'));
  const versao =
    versoes.find((item) => item.versao === pedida) ?? versoes.find((item) => item.situacao === 'aprovado') ?? versoes[0];
  if (!versao) return new Response('Você ainda não tem um DNA de Comunicação.', { status: 404 });

  return new Response(dnaEmMarkdown(versao, contexto.perfil.nome), {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Content-Disposition': `attachment; filename="dna-de-comunicacao-v${versao.versao}-${dataDoArquivo(new Date())}.md"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
