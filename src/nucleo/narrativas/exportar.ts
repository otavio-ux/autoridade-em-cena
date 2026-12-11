import { dataCurta } from '../textos';
import {
  CAMPOS_DA_NARRATIVA,
  NOMES_DAS_SITUACOES_DA_NARRATIVA,
  ROTULOS_DOS_CAMPOS,
  nomeDaCategoria,
  type CategoriaDeNarrativa,
  type Narrativa,
} from './conteudo';

/** Campos que nunca saem da plataforma na exportação (ficha 6.1: "envolvidos" é privado). */
export const CAMPOS_PRIVADOS = new Set(['envolvidos']);

/**
 * O banco de narrativas em Markdown, para atualizar a IA pessoal. Leva o
 * status de cada história e deixa de fora as pessoas envolvidas.
 */
export function narrativasEmMarkdown(
  narrativas: readonly Narrativa[],
  categorias: readonly CategoriaDeNarrativa[],
  nome: string | null,
  agora: Date,
): string {
  const linhas = [
    `# Banco de narrativas${nome ? ` de ${nome}` : ''}`,
    '',
    `Autoridade em Cena, Método PALCO de Aliny Mariano. Exportado em ${dataCurta(agora.toISOString())}.`,
    '',
    'Histórias reais, escritas por mim. Use em conteúdo público só as aprovadas para publicação, respeitando os limites e permissões de cada uma. As outras servem só para uso privado. Não invente detalhes, falas ou números que não estejam aqui. As pessoas envolvidas ficam fora deste arquivo.',
    '',
  ];
  const ordem = new Map(categorias.map((categoria, indice) => [categoria.codigo, indice]));
  const porCategoria = new Map<string, Narrativa[]>();
  for (const narrativa of narrativas) {
    const lista = porCategoria.get(narrativa.categoria) ?? [];
    lista.push(narrativa);
    porCategoria.set(narrativa.categoria, lista);
  }
  const codigos = [...porCategoria.keys()].sort((a, b) => (ordem.get(a) ?? 99) - (ordem.get(b) ?? 99) || a.localeCompare(b));
  for (const codigo of codigos) {
    linhas.push(`## ${nomeDaCategoria(categorias, codigo)}`, '');
    const lista = porCategoria.get(codigo)!.sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR'));
    for (const narrativa of lista) {
      linhas.push(`### ${narrativa.titulo}`, '', `Situação: ${NOMES_DAS_SITUACOES_DA_NARRATIVA[narrativa.situacao]}.`, '');
      for (const campo of CAMPOS_DA_NARRATIVA) {
        if (CAMPOS_PRIVADOS.has(campo)) continue;
        const valor = narrativa.campos[campo];
        if (valor) linhas.push(`- **${ROTULOS_DOS_CAMPOS[campo]}:** ${valor.replace(/\n+/g, ' ')}`);
      }
      linhas.push('');
    }
  }
  if (!narrativas.length) linhas.push('Nenhuma história cadastrada ainda.', '');
  return `${linhas.join('\n').trim()}\n`;
}
