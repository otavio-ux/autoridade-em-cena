import 'server-only';
import { cache } from 'react';
import { montarConteudoDasNarrativas } from '../nucleo/narrativas';
import { fonteDaSessao } from './fontes';

/** Categorias, ficha e histórias da pessoa, numa leitura só por pedido. */
export const lerNarrativas = cache(async () => {
  const fonte = await fonteDaSessao();
  const [conteudos, narrativas, etapas] = await Promise.all([
    fonte.conteudo.itens({ secao: 'narrativas' }),
    fonte.narrativas.listar(),
    fonte.etapas(),
  ]);
  return {
    conteudo: montarConteudoDasNarrativas(conteudos),
    narrativas,
    etapaConcluida: etapas.some((etapa) => etapa.etapa === 3 && etapa.concluidaEm !== null),
  };
});
