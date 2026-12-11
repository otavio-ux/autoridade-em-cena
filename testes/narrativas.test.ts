import { describe, expect, it } from 'vitest';
import {
  buscarNarrativas,
  contarPorCategoria,
  lacunasDaNarrativa,
  lerCamposDaNarrativa,
  montarConteudoDasNarrativas,
  narrativasEmMarkdown,
  precisaDeAutorizacao,
  type Narrativa,
} from '@/src/nucleo/narrativas';
import { conteudosDoDocumento } from './apoio/documento';

const CONTEUDO = montarConteudoDasNarrativas(conteudosDoDocumento(['narrativas']));

function narrativa(extras: Partial<Narrativa> = {}): Narrativa {
  return {
    id: 'n1',
    categoria: 'NC04',
    titulo: 'O relatório que ninguém lia',
    campos: {
      fato: 'Relatórios longos que ninguém usava.',
      envolvidos: 'Equipe da Padaria Central',
      desafio: 'A equipe decidia sem olhar os números.',
      decisao: 'Escolhi com a equipe três indicadores.',
      aprendizado: 'Relatório bom orienta decisão.',
      mensagem: 'Menos números, mais decisão.',
      limites: 'Sem o nome da empresa.',
    },
    situacao: 'aprovado_para_publicacao',
    versao: 2,
    criadoEm: '2026-12-11T10:00:00Z',
    atualizadoEm: '2026-12-11T11:00:00Z',
    ...extras,
  };
}

describe('conteúdo das narrativas', () => {
  it('lê as 12 categorias com 3 perguntas cada, a estrutura em seis linhas e o exemplo fictício', () => {
    expect(CONTEUDO.disponivel).toBe(true);
    expect(CONTEUDO.emAprovacao).toBe(false);
    expect(CONTEUDO.categorias).toHaveLength(12);
    expect(CONTEUDO.categorias.every((categoria) => categoria.perguntas.length === 3)).toBe(true);
    expect(CONTEUDO.categorias[0]).toMatchObject({ codigo: 'NC01', nome: 'Minha origem' });
    expect(CONTEUDO.estrutura).toContain('naquela época eu');
    expect(CONTEUDO.exemploFicticio).toContain('relatórios longos');
  });

  it('sem uma categoria visível, não abre o cadastro; em aprovação, avisa', () => {
    const semUma = conteudosDoDocumento(['narrativas']).filter((item) => item.chave !== 'NC07');
    expect(montarConteudoDasNarrativas(semUma).disponivel).toBe(false);
    expect(montarConteudoDasNarrativas(conteudosDoDocumento(['narrativas'], 'aguardando_aprovacao')).emAprovacao).toBe(true);
  });
});

describe('ficha da narrativa', () => {
  it('lê só os campos da ficha, sem espaços sobrando', () => {
    expect(lerCamposDaNarrativa({ fato: '  Aconteceu.  ', inventado: 'x', desafio: '', mensagem: 3 })).toEqual({
      fato: 'Aconteceu.',
    });
    expect(lerCamposDaNarrativa(['fato'])).toEqual({});
  });

  it('aponta o que falta pela regra da ficha: conflito, decisão, mudança ou aprendizado e mensagem', () => {
    expect(lacunasDaNarrativa({ fato: 'Algo aconteceu.' })).toEqual([
      'o desafio ou a tensão',
      'a decisão ou ação',
      'o que mudou ou o que você aprendeu',
      'a mensagem central',
    ]);
    expect(lacunasDaNarrativa(narrativa().campos)).toEqual([]);
    expect(lacunasDaNarrativa({ ...narrativa().campos, aprendizado: undefined, transformacao: 'Mudou a reunião.' })).toEqual([]);
  });

  it('história com pessoas envolvidas precisa da autorização registrada para ir a público', () => {
    expect(precisaDeAutorizacao({ envolvidos: 'Cliente X' })).toBe(true);
    expect(precisaDeAutorizacao({ envolvidos: 'Cliente X', limites: 'Autorizou por e-mail.' })).toBe(false);
    expect(precisaDeAutorizacao({ fato: 'Só eu.' })).toBe(false);
  });
});

describe('busca e exportação', () => {
  const lista = [
    narrativa(),
    narrativa({ id: 'n2', categoria: 'NC08', titulo: 'Bastidores da reunião', campos: { fato: 'Preparação com ansiedade.' } }),
  ];

  it('busca sem diferenciar acentos e maiúsculas, com todas as palavras, e filtra por categoria', () => {
    expect(buscarNarrativas(lista, { termo: 'RELATORIO' }).map((item) => item.id)).toEqual(['n1']);
    expect(buscarNarrativas(lista, { termo: 'preparacao ansiedade' }).map((item) => item.id)).toEqual(['n2']);
    expect(buscarNarrativas(lista, { termo: 'preparacao relatorio' })).toEqual([]);
    expect(buscarNarrativas(lista, { categoria: 'NC08' }).map((item) => item.id)).toEqual(['n2']);
    expect(buscarNarrativas(lista, {})).toHaveLength(2);
    expect(contarPorCategoria(lista).get('NC04')).toBe(1);
  });

  it('exporta em Markdown por categoria, com a situação, e deixa as pessoas envolvidas de fora', () => {
    const markdown = narrativasEmMarkdown(lista, CONTEUDO.categorias, 'Ana Souza', new Date('2026-12-11T12:00:00Z'));
    expect(markdown).toContain('# Banco de narrativas de Ana Souza');
    expect(markdown).toContain('## Meus erros');
    expect(markdown).toContain('## Meus bastidores');
    expect(markdown.indexOf('## Meus erros')).toBeLessThan(markdown.indexOf('## Meus bastidores'));
    expect(markdown).toContain('Situação: Aprovada para publicação.');
    expect(markdown).toContain('- **Limites e permissões:** Sem o nome da empresa.');
    expect(markdown).not.toContain('Padaria Central');
    expect(markdown).not.toContain('Pessoas envolvidas');
  });
});
