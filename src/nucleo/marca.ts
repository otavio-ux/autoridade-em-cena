/** Nomes e frases da marca, como no briefing. */
export const MARCA = {
  produto: 'Autoridade em Cena',
  criadora: 'por Aliny Mariano',
  categoria: 'Sua plataforma de Inteligência de Comunicação.',
  conceito: 'A inteligência dos bastidores de grandes personalidades, agora aplicada à sua comunicação.',
} as const;

/**
 * Fase de desenvolvimento publicada. Cada página e cada etapa dos Primeiros
 * passos diz em que fase chega; o que é de uma fase futura aparece como
 * "em construção", sem botões que não funcionam.
 */
export const FASE_PUBLICADA = 1;

/** Páginas de fases seguintes que já funcionam: a fase 2 entra no ar por partes. */
export const PAGINAS_ADIANTADAS: ReadonlySet<string> = new Set([
  '/meu-diagnostico',
  '/dna-de-comunicacao',
  '/minhas-narrativas',
  '/minha-autoridade',
]);

export const NOMES_DAS_FASES: Record<number, string> = {
  1: 'Estrutura e identidade',
  2: 'Personalização',
  3: 'Transferência de inteligência',
  4: 'Estúdio de Conteúdo',
  5: 'Desenvolvimento contínuo',
  6: 'Administração e lançamento',
};

/** Versão dos Termos de uso e da Política de privacidade que a pessoa aceita na primeira entrada. */
export const VERSAO_DOS_TERMOS = 'rascunho-2026-12-10';
