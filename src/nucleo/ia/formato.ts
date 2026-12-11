import { z } from 'zod';
import type { BlocoDeTexto } from './tipos';

/**
 * Pedido de formato por instrução, para quando o provedor não garante a
 * estrutura da resposta: o plano B da API e a prévia, que usa o Claude da
 * própria pessoa. Nos dois casos a validação rígida é feita depois, pelo
 * nosso código. Não depende do SDK, então pode rodar no navegador.
 */
export function instrucaoDeFormato(esquema: Record<string, unknown>): BlocoDeTexto {
  return {
    texto: [
      'Responda somente com um objeto JSON válido, sem nenhum texto antes ou depois e sem cercas de código.',
      'O objeto deve seguir exatamente este esquema JSON, com todos os campos obrigatórios:',
      JSON.stringify(esquema),
    ].join('\n'),
  };
}

/** Esquema JSON de uma estrutura do Zod, para usar em instruções. */
export function esquemaJsonDe(esquema: z.ZodType): Record<string, unknown> {
  return z.toJSONSchema(esquema) as Record<string, unknown>;
}
