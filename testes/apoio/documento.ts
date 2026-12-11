import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Conteudo } from '@/src/nucleo/conteudo';

const DOCUMENTO = JSON.parse(
  readFileSync(join(import.meta.dirname, '..', '..', 'supabase', 'conteudo', 'documento-mestre-v1.json'), 'utf8'),
) as { itens: Omit<Conteudo, 'id' | 'situacao' | 'versao' | 'aprovadoEm' | 'atualizadoEm' | 'fonte'>[] };

/** Itens do Documento-Mestre das seções pedidas, como o banco entrega (aprovados, salvo outra situação). */
export function conteudosDoDocumento(secoes: readonly string[], situacao: Conteudo['situacao'] = 'aprovado'): Conteudo[] {
  return DOCUMENTO.itens
    .filter((item) => secoes.includes(item.secao))
    .map((item, indice) => ({
      ...structuredClone(item),
      id: `id-${indice}`,
      situacao,
      versao: 2,
      aprovadoEm: situacao === 'aprovado' ? '2026-12-11T10:00:00Z' : null,
      atualizadoEm: '2026-12-11T10:00:00Z',
      fonte: null,
    }));
}
