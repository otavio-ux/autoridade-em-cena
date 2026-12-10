/**
 * Conteúdo da metodologia, vindo do Documento-Mestre PALCO da Aliny.
 *
 * Cada item tem uma situação: só o aprovado pela autora chega aos clientes.
 * Acesso de teste, equipe e autora também veem o que aguarda aprovação, com
 * aviso na tela.
 */

export type SituacaoDoConteudo = 'aguardando_aprovacao' | 'aprovado' | 'arquivado';

export type RotuloEditorial = 'base_autoral' | 'proposta' | 'exemplo_ficticio' | 'pendencia';

export type Papel = 'cliente' | 'equipe' | 'autora';

export interface ResumoDoConteudo {
  id: string;
  secao: string;
  chave: string;
  ordem: number;
  tipo: string;
  titulo: string;
  rotulo: RotuloEditorial;
  situacao: SituacaoDoConteudo;
  versao: number;
  aprovadoEm: string | null;
  atualizadoEm: string;
}

export interface Conteudo extends ResumoDoConteudo {
  dados: Record<string, unknown>;
  fonte: string | null;
}

export interface VersaoDoConteudo {
  versao: number;
  acao: 'importacao' | 'edicao' | 'aprovacao' | 'devolucao' | 'restauracao';
  situacao: SituacaoDoConteudo;
  titulo: string;
  dados: Record<string, unknown>;
  alteradoEm: string;
  alteradoPor: string | null;
}

export const FONTE_DO_CONTEUDO = 'Documento-Mestre PALCO, versão 1.0, de 10/12/2026';

/** Seções na ordem do Documento-Mestre, com os títulos dele. */
export const SECOES_DO_CONTEUDO = [
  { secao: 'palco', titulo: '1. Metodologia PALCO' },
  { secao: 'diagnostico', titulo: '2. Perguntas do diagnóstico' },
  { secao: 'indice', titulo: '3. Critérios do Índice de Comunicação' },
  { secao: 'identidade', titulo: '4. Questionário de identidade' },
  { secao: 'dna_exemplos', titulo: '5. Exemplos de DNA de Comunicação' },
  { secao: 'narrativas', titulo: '6. Perguntas orientadoras das narrativas' },
  { secao: 'autoridade', titulo: '7. Atividades de construção de autoridade' },
  { secao: 'tecnicas', titulo: '8. Técnicas e análises da base de conhecimento' },
  { secao: 'comandos', titulo: '9. Comandos de IA' },
  { secao: 'ia_pessoal', titulo: '10. Apresentação da IA pessoal' },
  { secao: 'laboratorio', titulo: '11. Exercícios do Laboratório' },
  { secao: 'apresentacao', titulo: '12. Apresentação, fotos e autorizações' },
  { secao: 'anexos', titulo: 'Anexos A, B e C' },
] as const;

export type Secao = (typeof SECOES_DO_CONTEUDO)[number]['secao'];

export function tituloDaSecao(secao: string): string | null {
  return SECOES_DO_CONTEUDO.find((item) => item.secao === secao)?.titulo ?? null;
}

export const NOMES_DAS_SITUACOES: Record<SituacaoDoConteudo, string> = {
  aguardando_aprovacao: 'Aguardando aprovação',
  aprovado: 'Aprovado',
  arquivado: 'Arquivado',
};

/** Os rótulos editoriais do próprio Documento-Mestre. */
export const NOMES_DOS_ROTULOS: Record<RotuloEditorial, string> = {
  base_autoral: 'Base autoral documentada',
  proposta: 'Proposta de implementação',
  exemplo_ficticio: 'Exemplo fictício',
  pendencia: 'Pendência de validação',
};

/** O que aconteceu em cada versão, para o meio da frase ("Versão 2: editada por..."). */
export const NOMES_DAS_ACOES: Record<VersaoDoConteudo['acao'], string> = {
  importacao: 'importada do Documento-Mestre',
  edicao: 'editada',
  aprovacao: 'aprovada',
  devolucao: 'aprovação retirada',
  restauracao: 'versão anterior restaurada',
};

/** Contagem por situação, para o painel. */
export function contarSituacoes(itens: readonly Pick<ResumoDoConteudo, 'situacao'>[]) {
  const contagem = { total: itens.length, aguardando_aprovacao: 0, aprovado: 0, arquivado: 0 };
  for (const item of itens) contagem[item.situacao] += 1;
  return contagem;
}

export function podeEditar(papel: Papel): boolean {
  return papel === 'equipe' || papel === 'autora';
}

export function podeAprovar(papel: Papel): boolean {
  return papel === 'autora';
}
