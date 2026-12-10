import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contarSituacoes, podeAprovar, podeEditar, SECOES_DO_CONTEUDO } from '@/src/nucleo/conteudo';
import { aplicarEdicao, limparTitulo, montarEditor, type NoDoEditor } from '@/src/nucleo/editor-de-conteudo';

interface ItemImportado {
  secao: string;
  chave: string;
  tipo: string;
  titulo: string;
  dados: Record<string, unknown>;
}

const DOCUMENTO = JSON.parse(
  readFileSync(join(import.meta.dirname, '..', 'supabase', 'conteudo', 'documento-mestre-v1.json'), 'utf8'),
) as { itens: ItemImportado[] };

const item = (chave: string) => {
  const encontrado = DOCUMENTO.itens.find((atual) => atual.chave === chave);
  if (!encontrado) throw new Error(`item ${chave} não encontrado`);
  return structuredClone(encontrado.dados);
};

/** Todos os campos editáveis do formulário, com o valor atual. */
function camposDoFormulario(nos: NoDoEditor[], campos = new Map<string, string>()) {
  for (const no of nos) {
    if (no.tipo === 'texto') campos.set(no.nome, no.valor);
    if (no.tipo === 'lista') for (const atual of no.itens) campos.set(atual.nome, atual.valor);
    if (no.tipo === 'tabela') for (const celula of [...no.cabecalho, ...no.linhas.flat()]) campos.set(celula.nome, celula.valor);
    if (no.tipo === 'grupo') camposDoFormulario(no.filhos, campos);
  }
  return campos;
}

const enviar = (campos: Map<string, string>) => (nome: string) => campos.get(nome) ?? null;

describe('editor do conteúdo', () => {
  it('cada seção do documento tem itens importados', () => {
    const secoes = new Set(DOCUMENTO.itens.map((atual) => atual.secao));
    expect([...secoes].sort()).toEqual(SECOES_DO_CONTEUDO.map((atual) => atual.secao).sort());
  });

  it('reenviar o formulário sem mudanças devolve exatamente os mesmos dados, em todos os 198 itens', () => {
    expect(DOCUMENTO.itens).toHaveLength(198);
    for (const atual of DOCUMENTO.itens) {
      const campos = camposDoFormulario(montarEditor(atual.dados));
      const resultado = aplicarEdicao(atual.dados, enviar(campos));
      expect(resultado, atual.chave).toEqual({ ok: true, dados: atual.dados });
    }
  });

  it('todo texto do item vira um campo do formulário, menos os fixos', () => {
    const dados = item('FICHA07');
    const campos = camposDoFormulario(montarEditor(dados));
    expect([...campos.keys()].sort()).toEqual(
      ['adaptacao', 'contexto', 'evitar', 'exemplo', 'porQue', 'quandoUsar', 'tecnica', 'titulo'].map((chave) => `c.${chave}`),
    );
  });

  it('muda só o texto enviado', () => {
    const dados = item('I1');
    const resultado = aplicarEdicao(dados, enviar(new Map([['c.texto', '  Texto revisado pela autora.  ']])));
    expect(resultado).toEqual({ ok: true, dados: { ...dados, texto: 'Texto revisado pela autora.' } });
  });

  it('códigos, dimensões e números não mudam, mesmo se enviados', () => {
    const dados = item('I1');
    const resultado = aplicarEdicao(
      dados,
      enviar(
        new Map([
          ['c.codigo', 'X9'],
          ['c.dimensao', 'Outra'],
          ['c.campoNovo', 'invasão'],
        ]),
      ),
    );
    expect(resultado).toEqual({ ok: true, dados });
    const faixas = item('faixas');
    const tentativa = aplicarEdicao(
      faixas,
      enviar(
        new Map([
          ['c.faixas.0.de', '5'],
          ['c.faixas.0.ate', '99'],
        ]),
      ),
    );
    expect(tentativa).toEqual({ ok: true, dados: faixas });
  });

  it('listas de textos aceitam item novo e remoção', () => {
    const dados = item('NC01') as { perguntas: string[] };
    const [primeira, segunda, terceira] = dados.perguntas;
    const resultado = aplicarEdicao(
      dados,
      enviar(
        new Map([
          ['c.perguntas.1', ''],
          ['c.perguntas.+', 'Que pessoa marcou o começo da sua trajetória?'],
        ]),
      ),
    );
    expect(resultado).toEqual({
      ok: true,
      dados: { ...dados, perguntas: [primeira, terceira, 'Que pessoa marcou o começo da sua trajetória?'] },
    });
    expect(segunda).toBeTruthy();
  });

  it('não deixa um texto obrigatório nem uma lista ficarem vazios', () => {
    expect(aplicarEdicao(item('I2'), enviar(new Map([['c.texto', '   ']])))).toEqual({
      ok: false,
      erro: 'O campo "Texto" ficou vazio.',
    });
    const dados = item('NC02') as { perguntas: string[] };
    const vazias = new Map(dados.perguntas.map((_, indice) => [`c.perguntas.${indice}`, '']));
    expect(aplicarEdicao(dados, enviar(vazias))).toEqual({ ok: false, erro: 'A lista "Perguntas" ficou sem itens.' });
  });

  it('tabelas mantêm a forma: só o texto das células muda', () => {
    const dados = item('anexo_b') as { blocos: { tipo: string; cabecalho?: string[]; linhas?: string[][] }[] };
    const indice = dados.blocos.findIndex((bloco) => bloco.tipo === 'tabela');
    expect(indice).toBeGreaterThanOrEqual(0);
    const resultado = aplicarEdicao(dados, enviar(new Map([[`c.blocos.${indice}.linhas.0.1`, 'Célula revisada']])));
    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    const tabela = (resultado.dados.blocos as typeof dados.blocos)[indice]!;
    expect(tabela.linhas?.[0]?.[1]).toBe('Célula revisada');
    expect(tabela.linhas).toHaveLength(dados.blocos[indice]!.linhas!.length);
  });

  it('recusa texto longo demais', () => {
    const resultado = aplicarEdicao(item('I3'), enviar(new Map([['c.texto', 'a'.repeat(20_001)]])));
    expect(resultado).toEqual({ ok: false, erro: 'O campo "Texto" passou de 20000 caracteres.' });
  });

  it('mostra o código e o tipo de resposta como informação fixa', () => {
    const nos = montarEditor(item('D03'));
    expect(nos).toContainEqual({ tipo: 'fixo', rotulo: 'Código', valor: 'D03' });
    const resposta = nos.find((no) => no.tipo === 'grupo' && no.rotulo === 'Resposta');
    expect(resposta?.tipo === 'grupo' && resposta.filhos).toContainEqual({
      tipo: 'fixo',
      rotulo: 'Tipo de resposta',
      valor: 'Múltipla escolha',
    });
  });

  it('título: obrigatório, espaços normalizados, até 200 caracteres', () => {
    expect(limparTitulo('  Ficha   revisada ')).toBe('Ficha revisada');
    expect(limparTitulo('   ')).toBeNull();
    expect(limparTitulo('a'.repeat(201))).toBeNull();
  });
});

describe('papéis e contagens', () => {
  it('equipe edita; só a autora aprova', () => {
    expect([podeEditar('cliente'), podeEditar('equipe'), podeEditar('autora')]).toEqual([false, true, true]);
    expect([podeAprovar('cliente'), podeAprovar('equipe'), podeAprovar('autora')]).toEqual([false, false, true]);
  });

  it('conta os itens por situação', () => {
    expect(
      contarSituacoes([{ situacao: 'aprovado' }, { situacao: 'aguardando_aprovacao' }, { situacao: 'aguardando_aprovacao' }]),
    ).toEqual({ total: 3, aguardando_aprovacao: 2, aprovado: 1, arquivado: 0 });
  });
});
