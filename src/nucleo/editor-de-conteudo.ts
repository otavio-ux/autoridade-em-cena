/**
 * Editor do conteúdo no painel.
 *
 * O formulário é montado a partir da estrutura de cada item: só os textos
 * mudam. Códigos, dimensões, números e a forma das tabelas ficam fixos, porque
 * o cálculo do Índice e as outras telas dependem deles. Listas de textos
 * (perguntas, opções, princípios) aceitam item novo e remoção (campo vazio).
 * Quem salva não consegue acrescentar chaves nem mudar tipos: a edição só
 * substitui valores que já existem.
 */

export type NoDoEditor =
  | { tipo: 'texto'; nome: string; rotulo: string; valor: string }
  | { tipo: 'fixo'; rotulo: string; valor: string }
  | { tipo: 'lista'; nome: string; rotulo: string; itens: { nome: string; valor: string }[]; novo: string }
  | { tipo: 'tabela'; rotulo: string; cabecalho: { nome: string; valor: string }[]; linhas: { nome: string; valor: string }[][] }
  | { tipo: 'grupo'; rotulo: string; filhos: NoDoEditor[] };

const ROTULOS: Record<string, string> = {
  adaptacao: 'Adaptação',
  aplicacao: 'Aplicação na plataforma',
  arquitetura: 'Arquitetura',
  ate: 'Até',
  autoavaliacao: 'Autoavaliação',
  blocos: 'Texto',
  boaResposta: 'O que faz uma boa resposta',
  cabecalho: 'Cabeçalho',
  categoria: 'Categoria',
  codigo: 'Código',
  combate: 'O que combate',
  comando: 'Comando',
  comandos: 'Comandos',
  contexto: 'Contexto',
  de: 'De',
  definicao: 'Definição',
  dica: 'Dica',
  dimensao: 'Dimensão',
  dimensoes: 'Dimensões',
  entrega: 'Entrega',
  enunciado: 'Enunciado',
  evitar: 'Evitar',
  exemplo: 'Exemplo',
  extra: 'Atividade extra',
  faixas: 'Faixas',
  finalidade: 'Finalidade',
  item: 'Item',
  itens: 'Itens',
  linhas: 'Linhas',
  naoSeAplica: 'Opção para quem ainda não teve a situação',
  niveis: 'Níveis da escala',
  nome: 'Nome',
  nota: 'Nota',
  numero: 'Número',
  objetivo: 'Objetivo',
  objetivoEPasso: 'Objetivo e passo a passo',
  opcional: 'Pergunta opcional',
  opcoes: 'Opções',
  orientacao: 'Orientação prática',
  original: 'Texto original do Documento-Mestre',
  passos: 'Passos',
  pergunta: 'Pergunta',
  perguntas: 'Perguntas',
  peso: 'Peso (%)',
  pilares: 'Pilares',
  porQue: 'Por que pode funcionar',
  premissa: 'Premissa',
  principios: 'Princípios',
  proposta: 'Proposta',
  quandoUsar: 'Quando usar',
  regra: 'Regra',
  regras: 'Regras',
  resposta: 'Resposta',
  rotulo: 'Rótulo',
  significado: 'Significado',
  sinais: 'Sinais',
  tecnica: 'Técnica',
  tema: 'Tema',
  tempo: 'Tempo',
  texto: 'Texto',
  titulo: 'Título',
  trabalha: 'O que trabalha',
  valor: 'Valor',
  video: 'Vídeo explicativo',
};

/** Chaves que estruturam o conteúdo: aparecem, mas não mudam no editor. */
const FIXAS = new Set(['codigo', 'dimensao', 'original', 'tipo']);

/** Tipos de bloco de texto (estrutura interna, não aparecem). */
const BLOCOS: Record<string, string> = {
  paragrafo: 'Parágrafo',
  campo: 'Campo',
  lista: 'Lista',
  tabela: 'Tabela',
  subtitulo: 'Subtítulo',
};

const TIPOS_DE_RESPOSTA: Record<string, string> = {
  multipla: 'Múltipla escolha',
  unica: 'Escolha única',
  aberta: 'Resposta aberta',
};

export const LIMITE_DE_TEXTO = 20_000;

type Objeto = Record<string, unknown>;

const ehObjeto = (valor: unknown): valor is Objeto => typeof valor === 'object' && valor !== null && !Array.isArray(valor);

const ehListaDeTextos = (valor: unknown): valor is string[] =>
  Array.isArray(valor) && valor.length > 0 && valor.every((item) => typeof item === 'string');

const ehTabela = (valor: unknown): valor is { tipo: 'tabela'; cabecalho: string[]; linhas: string[][] } =>
  ehObjeto(valor) &&
  valor.tipo === 'tabela' &&
  Array.isArray(valor.cabecalho) &&
  valor.cabecalho.every((celula) => typeof celula === 'string') &&
  Array.isArray(valor.linhas) &&
  valor.linhas.every((linha) => Array.isArray(linha) && linha.every((celula) => typeof celula === 'string'));

const juntar = (caminho: string, parte: string | number) => (caminho ? `${caminho}.${parte}` : String(parte));

export const nomeDoCampo = (caminho: string) => `c.${caminho}`;

export function rotuloDoCampo(chave: string): string {
  return ROTULOS[chave] ?? chave;
}

function rotuloDoElemento(elemento: unknown, chaveDaLista: string, indice: number): string {
  if (ehObjeto(elemento)) {
    if (typeof elemento.tipo === 'string' && BLOCOS[elemento.tipo]) return `${BLOCOS[elemento.tipo]} ${indice + 1}`;
    for (const chave of ['nome', 'item', 'dimensao', 'categoria']) {
      const valor = elemento[chave];
      if (typeof valor === 'string' && valor.trim()) return valor.trim().slice(0, 80);
    }
    if (typeof elemento.valor === 'number') return `Nível ${elemento.valor}`;
  }
  return `${rotuloDoCampo(chaveDaLista)}, item ${indice + 1}`;
}

function textoFixo(chave: string, valor: unknown): string {
  if (typeof valor === 'boolean') return valor ? 'Sim' : 'Não';
  if (chave === 'tipo' && typeof valor === 'string') return TIPOS_DE_RESPOSTA[valor] ?? valor;
  return String(valor);
}

function montarValor(chave: string, valor: unknown, caminho: string, rotulo: string): NoDoEditor | null {
  if (valor === null || valor === undefined) return null;
  if (typeof valor === 'string') {
    if (FIXAS.has(chave)) {
      if (chave === 'tipo' && BLOCOS[valor]) return null;
      return valor
        ? { tipo: 'fixo', rotulo: chave === 'tipo' ? 'Tipo de resposta' : rotulo, valor: textoFixo(chave, valor) }
        : null;
    }
    return { tipo: 'texto', nome: nomeDoCampo(caminho), rotulo, valor };
  }
  if (typeof valor === 'number' || typeof valor === 'boolean') {
    return { tipo: 'fixo', rotulo, valor: textoFixo(chave, valor) };
  }
  if (Array.isArray(valor)) {
    if (valor.length === 0) return null;
    if (ehListaDeTextos(valor)) {
      return {
        tipo: 'lista',
        nome: nomeDoCampo(caminho),
        rotulo,
        itens: valor.map((item, indice) => ({ nome: nomeDoCampo(juntar(caminho, indice)), valor: item })),
        novo: nomeDoCampo(juntar(caminho, '+')),
      };
    }
    const filhos = valor
      .map((elemento, indice) => montarValor('', elemento, juntar(caminho, indice), rotuloDoElemento(elemento, chave, indice)))
      .filter((no): no is NoDoEditor => no !== null);
    return { tipo: 'grupo', rotulo, filhos };
  }
  if (ehTabela(valor)) {
    return {
      tipo: 'tabela',
      rotulo,
      cabecalho: valor.cabecalho.map((celula, coluna) => ({
        nome: nomeDoCampo(juntar(juntar(caminho, 'cabecalho'), coluna)),
        valor: celula,
      })),
      linhas: valor.linhas.map((linha, numero) =>
        linha.map((celula, coluna) => ({
          nome: nomeDoCampo(juntar(juntar(juntar(caminho, 'linhas'), numero), coluna)),
          valor: celula,
        })),
      ),
    };
  }
  if (ehObjeto(valor)) {
    const filhos = Object.entries(valor)
      .map(([filho, conteudo]) => montarValor(filho, conteudo, juntar(caminho, filho), rotuloDoCampo(filho)))
      .filter((no): no is NoDoEditor => no !== null);
    // Um bloco com um texto só vira o próprio campo (ex.: "Parágrafo 2").
    const [unico] = filhos;
    if (filhos.length === 1 && unico && (unico.tipo === 'texto' || unico.tipo === 'lista')) return { ...unico, rotulo };
    return { tipo: 'grupo', rotulo, filhos };
  }
  return null;
}

/** Monta os campos do formulário a partir dos dados do item. */
export function montarEditor(dados: Objeto): NoDoEditor[] {
  return Object.entries(dados)
    .map(([chave, valor]) => montarValor(chave, valor, chave, rotuloDoCampo(chave)))
    .filter((no): no is NoDoEditor => no !== null);
}

export type ResultadoDaEdicao = { ok: true; dados: Objeto } | { ok: false; erro: string };

class ErroDaEdicao extends Error {}

function limparTexto(texto: string): string {
  return texto.replace(/\r\n?/g, '\n').trim();
}

/**
 * Aplica o que veio do formulário sobre os dados atuais. Só os textos que já
 * existem mudam; listas de textos aceitam item novo e remoção. Um texto que
 * tinha conteúdo não pode ficar vazio, nem uma lista ficar sem itens.
 */
export function aplicarEdicao(dados: Objeto, campo: (nome: string) => string | null): ResultadoDaEdicao {
  function texto(atual: string, caminho: string, rotulo: string, podeFicarVazio: boolean): string {
    const enviado = campo(nomeDoCampo(caminho));
    if (enviado === null) return atual;
    const novo = limparTexto(enviado);
    if (novo.length > LIMITE_DE_TEXTO) throw new ErroDaEdicao(`O campo "${rotulo}" passou de ${LIMITE_DE_TEXTO} caracteres.`);
    if (!novo && atual.trim() && !podeFicarVazio) throw new ErroDaEdicao(`O campo "${rotulo}" ficou vazio.`);
    return novo;
  }

  function aplicar(chave: string, valor: unknown, caminho: string, rotulo: string): unknown {
    if (typeof valor === 'string') return FIXAS.has(chave) ? valor : texto(valor, caminho, rotulo, false);
    if (Array.isArray(valor)) {
      if (ehListaDeTextos(valor)) {
        const itens = valor
          .map((item, indice) => texto(item, juntar(caminho, indice), `${rotulo}, item ${indice + 1}`, true))
          .filter(Boolean);
        const novo = texto('', juntar(caminho, '+'), `${rotulo}, item novo`, true);
        if (novo) itens.push(novo);
        if (itens.length === 0) throw new ErroDaEdicao(`A lista "${rotulo}" ficou sem itens.`);
        return itens;
      }
      return valor.map((elemento, indice) =>
        aplicar('', elemento, juntar(caminho, indice), rotuloDoElemento(elemento, chave, indice)),
      );
    }
    if (ehTabela(valor)) {
      return {
        ...valor,
        cabecalho: valor.cabecalho.map((celula, coluna) =>
          texto(celula, juntar(juntar(caminho, 'cabecalho'), coluna), `${rotulo}, cabeçalho`, true),
        ),
        linhas: valor.linhas.map((linha, numero) =>
          linha.map((celula, coluna) =>
            texto(celula, juntar(juntar(juntar(caminho, 'linhas'), numero), coluna), `${rotulo}, linha ${numero + 1}`, true),
          ),
        ),
      };
    }
    if (ehObjeto(valor)) {
      return Object.fromEntries(
        Object.entries(valor).map(([filho, conteudo]) => [
          filho,
          aplicar(filho, conteudo, juntar(caminho, filho), rotuloDoCampo(filho)),
        ]),
      );
    }
    return valor;
  }

  try {
    const resultado = aplicar('', dados, '', 'Conteúdo');
    return { ok: true, dados: resultado as Objeto };
  } catch (erro) {
    if (erro instanceof ErroDaEdicao) return { ok: false, erro: erro.message };
    throw erro;
  }
}

/** Título do item: obrigatório, até 200 caracteres. */
export function limparTitulo(texto: unknown): string | null {
  if (typeof texto !== 'string') return null;
  const titulo = texto.replace(/\s+/g, ' ').trim();
  return titulo.length >= 1 && titulo.length <= 200 ? titulo : null;
}
