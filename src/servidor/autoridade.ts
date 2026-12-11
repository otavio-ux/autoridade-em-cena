import 'server-only';
import { cache } from 'react';
import { montarConteudoDaAutoridade } from '../nucleo/autoridade';
import { fonteDaSessao } from './fontes';

/** Atividades, fichas, mapa e plano da pessoa, numa leitura só por pedido. */
export const lerAutoridade = cache(async () => {
  const fonte = await fonteDaSessao();
  const [conteudos, mapa, etapas] = await Promise.all([
    fonte.conteudo.itens({ secoes: ['autoridade', 'tecnicas'] }),
    fonte.autoridade.mapa(),
    fonte.etapas(),
  ]);
  return {
    conteudo: montarConteudoDaAutoridade(conteudos),
    mapa,
    etapaConcluida: etapas.some((etapa) => etapa.etapa === 4 && etapa.concluidaEm !== null),
  };
});
