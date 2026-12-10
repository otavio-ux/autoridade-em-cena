import 'server-only';
import { cache } from 'react';
import { montarConteudoDoDiagnostico } from '../nucleo/conteudo-do-diagnostico';
import { fonteDaSessao } from './fontes';

/**
 * Tudo o que as páginas do diagnóstico usam, numa leitura só por pedido:
 * o conteúdo visível para a pessoa (aprovado, ou em aprovação para quem
 * testa) e os diagnósticos dela.
 */
export const lerDiagnosticos = cache(async () => {
  const fonte = await fonteDaSessao();
  const [doDiagnostico, doIndice, diagnosticos] = await Promise.all([
    fonte.conteudo.itens({ secao: 'diagnostico' }),
    fonte.conteudo.itens({ secao: 'indice' }),
    fonte.diagnostico.listar(),
  ]);
  const conteudo = montarConteudoDoDiagnostico([...doDiagnostico, ...doIndice]);
  const emAndamento = diagnosticos.find((diagnostico) => diagnostico.concluidoEm === null) ?? null;
  const concluidos = diagnosticos
    .filter((diagnostico) => diagnostico.concluidoEm !== null)
    .sort((a, b) => b.concluidoEm!.localeCompare(a.concluidoEm!));
  return { conteudo, emAndamento, concluidos };
});
