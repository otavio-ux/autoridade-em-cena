import { dataCurta } from '../textos';
import { NOMES_DAS_ORIGENS, type VersaoDoDna } from './esquema';

/** O DNA em Markdown, para baixar e levar para outras ferramentas. */
export function dnaEmMarkdown(versao: VersaoDoDna, nome: string | null): string {
  const { conteudo } = versao;
  const linhas = [
    `# DNA de Comunicação${nome ? ` de ${nome}` : ''}`,
    '',
    `Versão ${versao.versao}${versao.situacao === 'aprovado' && versao.aprovadoEm ? `, aprovada em ${dataCurta(versao.aprovadoEm)}` : ', rascunho'}. Autoridade em Cena, Método PALCO de Aliny Mariano.`,
    '',
    '## Mensagem central',
    '',
    conteudo.mensagemCentral,
    '',
  ];
  for (const item of conteudo.itens) {
    linhas.push(
      `## ${item.item}`,
      '',
      item.texto,
      '',
      `_${NOMES_DAS_ORIGENS[item.origem]}${item.base ? `: ${item.base}` : ''}_`,
      '',
    );
  }
  if (conteudo.pendencias.length) {
    linhas.push('## O que falta validar', '', ...conteudo.pendencias.map((pendencia) => `- ${pendencia}`), '');
  }
  return `${linhas.join('\n').trim()}\n`;
}
