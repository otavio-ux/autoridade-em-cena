import { dataCurta } from '../textos';
import { FONTES, NOMES_DAS_FONTES, type ConteudoDaAutoridade, type MapaDeAutoridade } from './conteudo';
import { NOMES_DOS_FORMATOS } from './esquema';

const comPonto = (texto: string) => (/[.!?…:]$/.test(texto.trim()) ? texto.trim() : `${texto.trim()}.`);

/** O mapa e o plano de autoridade em Markdown, para guardar ou levar para a IA pessoal. */
export function autoridadeEmMarkdown(
  mapa: MapaDeAutoridade,
  conteudo: ConteudoDaAutoridade,
  nome: string | null,
  agora: Date,
): string {
  const tituloDaAtividade = new Map(conteudo.atividades.map((atividade) => [atividade.codigo, atividade.titulo]));
  const linhas = [
    `# Minha autoridade${nome ? `: ${nome}` : ''}`,
    '',
    `Autoridade em Cena, Método PALCO de Aliny Mariano. Exportado em ${dataCurta(agora.toISOString())}.`,
    '',
    '## Mapa de autoridade',
    '',
  ];
  for (const fonte of FONTES) {
    linhas.push(`### ${NOMES_DAS_FONTES[fonte]}`, '');
    if (!mapa.fontes[fonte].length) linhas.push('Nada registrado ainda.');
    for (const entrada of mapa.fontes[fonte]) {
      linhas.push(
        `- ${comPonto(entrada.texto.replace(/\n+/g, ' '))}${entrada.demonstravel ? ' Posso demonstrar.' : ''}${entrada.fonteEPublico ? ` Fonte e público: ${comPonto(entrada.fonteEPublico)}` : ''}`,
      );
    }
    linhas.push('');
  }
  linhas.push('### Territórios', '');
  linhas.push(...(mapa.territorios.length ? mapa.territorios.map((territorio) => `- ${territorio}`) : ['Nenhum ainda.']), '');

  const plano = mapa.plano;
  if (plano) {
    linhas.push('## Plano inicial de autoridade', '', `**Associação central:** ${plano.associacaoCentral}`, '');
    for (const item of plano.territorios) linhas.push(`- **${item.territorio}:** ${item.porque}`);
    linhas.push('');
    for (const semana of plano.semanas) {
      linhas.push(`### Semana ${semana.semana}: ${semana.foco}`, '');
      for (const acao of semana.acoes) {
        const atividade = acao.atividade
          ? ` Atividade ${acao.atividade}${tituloDaAtividade.has(acao.atividade) ? `, ${tituloDaAtividade.get(acao.atividade)}` : ''}.`
          : '';
        linhas.push(
          `- [${acao.feita ? 'x' : ' '}] ${comPonto(acao.acao)} Fonte: ${NOMES_DAS_FONTES[acao.fonte]}. Formato: ${NOMES_DOS_FORMATOS[acao.formato].toLowerCase()}. Registro: ${comPonto(acao.entrega)}${atividade}`,
        );
      }
      linhas.push('');
    }
    if (plano.provasQueFaltam.length)
      linhas.push('### Provas que faltam', '', ...plano.provasQueFaltam.map((prova) => `- ${prova}`), '');
    if (plano.cuidados.length) linhas.push('### Cuidados', '', ...plano.cuidados.map((cuidado) => `- ${cuidado}`), '');
  }

  const feitas = conteudo.atividades.filter((atividade) => mapa.atividades[atividade.codigo]?.feita);
  if (feitas.length) {
    linhas.push('## Atividades feitas', '');
    for (const atividade of feitas) {
      const registro = mapa.atividades[atividade.codigo]!;
      linhas.push(
        `- **${atividade.titulo}** (${dataCurta(registro.em)})${registro.registro ? `: ${registro.registro.replace(/\n+/g, ' ')}` : ''}`,
      );
    }
    linhas.push('');
  }
  return `${linhas.join('\n').trim()}\n`;
}
