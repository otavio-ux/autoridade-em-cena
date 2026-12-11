import 'server-only';
import { cache } from 'react';
import { montarConteudoDoDna } from '../nucleo/dna';
import { fonteDaSessao } from './fontes';

/** Tudo o que as páginas do DNA usam, numa leitura só por pedido. */
export const lerDna = cache(async () => {
  const fonte = await fonteDaSessao();
  const [conteudos, respostas, versoes] = await Promise.all([
    fonte.conteudo.itens({ secoes: ['identidade', 'dna_exemplos'] }),
    fonte.dna.questionario(),
    fonte.dna.versoes(),
  ]);
  return {
    conteudo: montarConteudoDoDna(conteudos),
    respostas,
    versoes,
    atual: versoes[0] ?? null,
    aprovada: versoes.find((versao) => versao.situacao === 'aprovado') ?? null,
  };
});
