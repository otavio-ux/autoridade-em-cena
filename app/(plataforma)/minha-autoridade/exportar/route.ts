import { autoridadeEmMarkdown, lerMapa, montarConteudoDaAutoridade } from '@/src/nucleo/autoridade';
import { dataDoArquivo } from '@/src/nucleo/textos';
import { fonteDaSessao } from '@/src/servidor/fontes';
import { lerContexto } from '@/src/servidor/sessao';

/** O mapa, o plano e as atividades feitas, em Markdown. Só da própria pessoa. */
export async function GET(): Promise<Response> {
  const contexto = await lerContexto();
  if (!contexto) return new Response('Entre na plataforma para baixar o seu plano.', { status: 401 });
  if (!contexto.acesso) return new Response('O seu acesso não está ativo.', { status: 403 });

  let arquivo: string;
  try {
    const fonte = await fonteDaSessao();
    const [conteudos, mapa] = await Promise.all([
      fonte.conteudo.itens({ secoes: ['autoridade', 'tecnicas'] }),
      fonte.autoridade.mapa(),
    ]);
    arquivo = autoridadeEmMarkdown(
      mapa ?? lerMapa(null),
      montarConteudoDaAutoridade(conteudos),
      contexto.perfil.nome,
      new Date(),
    );
  } catch {
    return new Response('Não conseguimos montar o arquivo agora. Tente de novo em alguns minutos.', { status: 503 });
  }
  return new Response(arquivo, {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Content-Disposition': `attachment; filename="minha-autoridade-${dataDoArquivo(new Date())}.md"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
