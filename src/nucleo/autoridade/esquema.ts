import { z } from 'zod';

/** Os cinco formatos da ficha 27 (Mapa de memória e repetição): uma associação central, cinco formatos. */
export const FORMATOS_DO_PLANO = ['historia', 'opiniao', 'prova', 'dica', 'conversa'] as const;
export type FormatoDoPlano = (typeof FORMATOS_DO_PLANO)[number];

export const NOMES_DOS_FORMATOS: Record<FormatoDoPlano, string> = {
  historia: 'História',
  opiniao: 'Opinião',
  prova: 'Prova',
  dica: 'Dica',
  conversa: 'Conversa',
};

const FONTES_DO_PLANO = ['conhecimento', 'experiencia', 'visao', 'prova'] as const;

/** O que a IA devolve. Limites conferidos pelo nosso código (a API não os aplica). */
export const PlanoGeradoSchema = z.object({
  associacaoCentral: z
    .string()
    .min(10)
    .max(240)
    .describe('A ideia pela qual a pessoa quer ser lembrada, em uma frase, ligada aos territórios dela.'),
  territorios: z
    .array(
      z.object({
        territorio: z.string().min(2).max(160).describe('Exatamente como a pessoa escreveu na lista de territórios.'),
        porque: z.string().min(10).max(300),
      }),
    )
    .min(1)
    .max(4),
  semanas: z
    .array(
      z.object({
        semana: z.number().int(),
        foco: z.string().min(5).max(160),
        acoes: z
          .array(
            z.object({
              acao: z.string().min(10).max(300),
              fonte: z.enum(FONTES_DO_PLANO),
              formato: z.enum(FORMATOS_DO_PLANO),
              atividade: z.string().nullable().describe('Código de uma atividade da lista (AT01 a AT10) ou null.'),
              entrega: z.string().min(5).max(200).describe('O que registrar para saber que a ação foi feita.'),
            }),
          )
          .min(2)
          .max(3),
      }),
    )
    .length(4),
  provasQueFaltam: z.array(z.string().min(10).max(260)).max(5),
  cuidados: z.array(z.string().min(10).max(260)).min(1).max(4),
});

export type PlanoGerado = z.infer<typeof PlanoGeradoSchema>;

/** Como o plano fica guardado: o gerado pela IA, depois editado e acompanhado pela pessoa. */
export const PlanoSalvoSchema = z.object({
  versaoDoEsquema: z.literal(1),
  modelo: z.string().nullable(),
  associacaoCentral: z.string().max(240),
  territorios: z.array(z.object({ territorio: z.string().max(160), porque: z.string().max(300) })).max(4),
  semanas: z
    .array(
      z.object({
        semana: z.number().int().min(1).max(4),
        foco: z.string().max(160),
        acoes: z
          .array(
            z.object({
              acao: z.string().max(300),
              fonte: z.enum(FONTES_DO_PLANO),
              formato: z.enum(FORMATOS_DO_PLANO),
              atividade: z.string().nullable(),
              entrega: z.string().max(200),
              feita: z.boolean(),
            }),
          )
          .max(3),
      }),
    )
    .length(4),
  provasQueFaltam: z.array(z.string().max(260)).max(5),
  cuidados: z.array(z.string().max(260)).max(4),
});

export type PlanoSalvo = z.infer<typeof PlanoSalvoSchema>;

export function acoesDoPlano(plano: PlanoSalvo): {
  total: number;
  feitas: number;
} {
  const acoes = plano.semanas.flatMap((semana) => semana.acoes);
  return { total: acoes.length, feitas: acoes.filter((acao) => acao.feita).length };
}
