import { montarConteudoDasNarrativas, narrativasEmMarkdown } from '@/src/nucleo/narrativas';
import { dataDoArquivo } from '@/src/nucleo/textos';
import { fonteDaSessao } from '@/src/servidor/fontes';
import { lerContexto } from '@/src/servidor/sessao';

/** O banco de narrativas em Markdown, sem as pessoas envolvidas. Só da própria pessoa. */
export async function GET(): Promise<Response> {
  const contexto = await lerContexto();
  if (!contexto) return new Response('Entre na plataforma para baixar o seu banco de narrativas.', { status: 401 });
  if (!contexto.acesso) return new Response('O seu acesso não está ativo.', { status: 403 });

  let arquivo: string;
  try {
    const fonte = await fonteDaSessao();
    const [conteudos, narrativas] = await Promise.all([fonte.conteudo.itens({ secao: 'narrativas' }), fonte.narrativas.listar()]);
    const agora = new Date();
    arquivo = narrativasEmMarkdown(narrativas, montarConteudoDasNarrativas(conteudos).categorias, contexto.perfil.nome, agora);
  } catch {
    return new Response('Não conseguimos montar o arquivo agora. Tente de novo em alguns minutos.', { status: 503 });
  }
  return new Response(arquivo, {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Content-Disposition': `attachment; filename="banco-de-narrativas-${dataDoArquivo(new Date())}.md"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
