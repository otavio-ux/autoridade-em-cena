import { z } from 'zod';

/** Os 17 itens do DNA de Comunicação, na ordem dos exemplos do Documento-Mestre (seção 5). */
export const ITENS_DO_DNA = [
  'Essência da comunicação',
  'Posicionamento',
  'Diferenciais',
  'Atributos de identidade',
  'Atributos de autoridade',
  'Personalidade de comunicação',
  'Tom de voz',
  'Vocabulário recomendado',
  'Expressões a evitar',
  'Territórios de comunicação',
  'Temas centrais',
  'Público prioritário',
  'Percepção desejada',
  'Referências de comunicação',
  'Técnicas de expressão recomendadas',
  'Diretrizes de autenticidade',
  'Recomendações de formatos de conteúdo',
] as const;

export type ItemDoDnaNome = (typeof ITENS_DO_DNA)[number];

/** O que a IA devolve. Limites conferidos pelo nosso código (a API não os aplica). */
export const DnaGeradoSchema = z.object({
  mensagemCentral: z.string().min(20).max(300).describe('A mensagem central da pessoa, em uma frase.'),
  itens: z
    .array(
      z.object({
        item: z.enum(ITENS_DO_DNA),
        texto: z.string().min(10).max(800),
        origem: z.enum(['informado', 'interpretado', 'hipotese']),
        base: z.string().max(300).describe('Em que resposta o item se apoia; vazio só para hipótese sem base direta.'),
      }),
    )
    .length(17),
  pendencias: z.array(z.string().min(10).max(260)).max(8),
});

export type DnaGerado = z.infer<typeof DnaGeradoSchema>;

/** Como o DNA fica guardado em cada versão (gerado pela IA, editado pela pessoa ou restaurado). */
export const DnaSalvoSchema = z.object({
  versaoDoEsquema: z.literal(1),
  mensagemCentral: z.string().max(300),
  itens: z
    .array(
      z.object({
        item: z.enum(ITENS_DO_DNA),
        texto: z.string().max(800),
        origem: z.enum(['informado', 'interpretado', 'hipotese', 'editado']),
        base: z.string().max(300),
      }),
    )
    .length(17),
  pendencias: z.array(z.string().max(260)).max(8),
});

export type DnaSalvo = z.infer<typeof DnaSalvoSchema>;

export const NOMES_DAS_ORIGENS: Record<DnaSalvo['itens'][number]['origem'], string> = {
  informado: 'Do que você informou',
  interpretado: 'Interpretado das suas respostas',
  hipotese: 'Hipótese a validar',
  editado: 'Escrito por você',
};

export interface VersaoDoDna {
  versao: number;
  origem: 'ia' | 'edicao' | 'restauracao';
  situacao: 'rascunho' | 'aprovado' | 'substituido';
  conteudo: DnaSalvo;
  modelo: string | null;
  criadoEm: string;
  aprovadoEm: string | null;
}

export const NOMES_DAS_ORIGENS_DA_VERSAO: Record<VersaoDoDna['origem'], string> = {
  ia: 'gerada pela IA',
  edicao: 'editada por você',
  restauracao: 'restaurada de uma versão anterior',
};
