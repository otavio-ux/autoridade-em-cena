import { dataDoArquivo } from '@/src/nucleo/textos';
import { fonteDaSessao } from '@/src/servidor/fontes';
import { lerContexto } from '@/src/servidor/sessao';

/** Exportação dos dados pessoais (LGPD), num arquivo JSON. Só os dados da própria pessoa. */
export async function GET(): Promise<Response> {
  const contexto = await lerContexto();
  if (!contexto) return new Response('Entre na plataforma para baixar os seus dados.', { status: 401 });

  let dados: unknown;
  try {
    dados = await (await fonteDaSessao()).exportarDados();
  } catch {
    return new Response('Não conseguimos montar o arquivo agora. Tente de novo em alguns minutos.', { status: 503 });
  }

  const agora = new Date();
  const corpo = JSON.stringify(
    { plataforma: 'Autoridade em Cena', gerado_em: agora.toISOString(), dados },
    null,
    2,
  );
  return new Response(corpo, {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="autoridade-em-cena-meus-dados-${dataDoArquivo(agora)}.json"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
