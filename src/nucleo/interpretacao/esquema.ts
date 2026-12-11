import { z } from 'zod';
import { DIMENSOES } from '../indice';

/**
 * Leitura do diagnóstico feita pela IA. Limites de tamanho e de quantidade
 * são conferidos pelo nosso código (a API não os aplica).
 */
export const InterpretacaoSchema = z.object({
  leitura: z.string().min(200).max(1800).describe('Dois ou três parágrafos curtos, separados por linha em branco.'),
  pontosFortes: z
    .array(
      z.object({
        dimensao: z.enum(DIMENSOES),
        comoAproveitar: z.string().min(30).max(500),
      }),
    )
    .min(1)
    .max(2),
  prioridade: z.object({
    dimensao: z.enum(DIMENSOES),
    porque: z.string().min(40).max(700),
    ligacaoComOPalco: z.string().min(20).max(500),
  }),
  sugestaoDeAjuste: z
    .object({
      dimensao: z.enum(DIMENSOES),
      motivo: z.string().min(30).max(500),
    })
    .nullable(),
  semanas: z
    .array(
      z.object({
        semana: z.int().min(1).max(4),
        habilidade: z.string().min(8).max(220),
        exercicio: z.string().min(10).max(400),
        exercicioDoLaboratorio: z.int().min(1).max(60).nullable(),
        aplicacaoReal: z.string().min(10).max(400),
        evidencia: z.string().min(10).max(300),
      }),
    )
    .length(4),
  perguntasParaRefinar: z.array(z.string().min(10).max(240)).max(3),
});

export type Interpretacao = z.infer<typeof InterpretacaoSchema>;

/** Como a leitura fica guardada no diagnóstico. */
export const InterpretacaoSalvaSchema = z.object({
  versao: z.literal(1),
  /** Prioridades do plano quando a leitura foi gerada. */
  prioridades: z.array(z.enum(DIMENSOES)).min(1).max(2),
  modelo: z.string(),
  conteudo: InterpretacaoSchema,
});

export type InterpretacaoSalva = z.infer<typeof InterpretacaoSalvaSchema>;
