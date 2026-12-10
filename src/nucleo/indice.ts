/**
 * Índice de Comunicação, pelas regras do Documento-Mestre (seção 3):
 *
 * - cada resposta r de 1 a 5 vale (r − 1) × 25;
 * - dimensão = média das respostas válidas, só com 4 ou 5 válidas
 *   (com 4, a nota é parcial); "não se aplica" é não respondido, nunca zero;
 * - Índice = 0,20 × cada dimensão, sem arredondar no meio, e o resultado
 *   final arredondado a inteiro, metade para cima, entre 0 e 100;
 * - sem as cinco dimensões, não há Índice; com item ausente, é provisório.
 *
 * A nota vem só dos 25 indicadores (I1 a A5), nunca do contexto (D01 a D17).
 * As contas usam inteiros (vigésimos de ponto), para não haver erro de
 * arredondamento do computador.
 */

export const DIMENSOES = ['Identidade', 'Narrativa', 'Performance', 'Influência', 'Autoridade'] as const;

export type Dimensao = (typeof DIMENSOES)[number];

export const LETRA_DA_DIMENSAO: Record<Dimensao, string> = {
  Identidade: 'I',
  Narrativa: 'N',
  Performance: 'P',
  Influência: 'F',
  Autoridade: 'A',
};

const itensDe = (dimensao: Dimensao): readonly string[] =>
  [1, 2, 3, 4, 5].map((numero) => `${LETRA_DA_DIMENSAO[dimensao]}${numero}`);

export const ITENS_DA_DIMENSAO: Record<Dimensao, readonly string[]> = {
  Identidade: itensDe('Identidade'),
  Narrativa: itensDe('Narrativa'),
  Performance: itensDe('Performance'),
  Influência: itensDe('Influência'),
  Autoridade: itensDe('Autoridade'),
};

export const CODIGOS_DOS_ITENS: readonly string[] = DIMENSOES.flatMap((dimensao) => ITENS_DA_DIMENSAO[dimensao]);

export const CODIGOS_DE_CONTEXTO: readonly string[] = Array.from(
  { length: 17 },
  (_, indice) => `D${String(indice + 1).padStart(2, '0')}`,
);

export type RespostaDoItem = 1 | 2 | 3 | 4 | 5 | 'na';

export type RespostaDeContexto = string | string[];

export type Respostas = Record<string, RespostaDoItem | RespostaDeContexto | undefined>;

export function ehRespostaDoItem(valor: unknown): valor is RespostaDoItem {
  return valor === 'na' || (typeof valor === 'number' && Number.isInteger(valor) && valor >= 1 && valor <= 5);
}

export interface NotaDaDimensao {
  dimensao: Dimensao;
  /** Nota exata (pode ter fração, ex.: 56,25 com 4 respostas). Null sem respostas válidas suficientes. */
  nota: number | null;
  /** Nota para mostrar: inteira, metade para cima. */
  notaExibida: number | null;
  /** Respostas de 1 a 5. */
  validas: number;
  /** Itens respondidos, contando "não se aplica". */
  respondidas: number;
  parcial: boolean;
}

export interface Faixa {
  de: number;
  ate: number;
  nome: string;
  significado: string;
}

export interface ResultadoDoIndice {
  dimensoes: NotaDaDimensao[];
  /** Null quando falta alguma dimensão. */
  indice: number | null;
  /** Há item sem resposta válida (ausente ou "não se aplica"). */
  provisorio: boolean;
  validas: number;
  respondidas: number;
}

export const MINIMO_DE_VALIDAS = 4;

/** Nota da dimensão em vigésimos de ponto (inteiro), ou null. */
function vigesimos(respostas: Respostas, dimensao: Dimensao): { valor: number | null; validas: number; respondidas: number } {
  let soma = 0;
  let validas = 0;
  let respondidas = 0;
  for (const codigo of ITENS_DA_DIMENSAO[dimensao]) {
    const resposta = respostas[codigo];
    if (!ehRespostaDoItem(resposta)) continue;
    respondidas += 1;
    if (resposta === 'na') continue;
    soma += (resposta - 1) * 25;
    validas += 1;
  }
  // soma é múltiplo de 25 e validas é 4 ou 5: soma × 20 / validas é sempre inteiro.
  return { valor: validas >= MINIMO_DE_VALIDAS ? (soma * 20) / validas : null, validas, respondidas };
}

export function calcularIndice(respostas: Respostas): ResultadoDoIndice {
  let somaDosVigesimos = 0;
  let completas = 0;
  let validas = 0;
  let respondidas = 0;
  const dimensoes = DIMENSOES.map((dimensao): NotaDaDimensao => {
    const calculo = vigesimos(respostas, dimensao);
    validas += calculo.validas;
    respondidas += calculo.respondidas;
    if (calculo.valor !== null) {
      somaDosVigesimos += calculo.valor;
      completas += 1;
    }
    return {
      dimensao,
      nota: calculo.valor === null ? null : calculo.valor / 20,
      notaExibida: calculo.valor === null ? null : Math.floor((calculo.valor + 10) / 20),
      validas: calculo.validas,
      respondidas: calculo.respondidas,
      parcial: calculo.valor !== null && calculo.validas < 5,
    };
  });
  // Índice = soma das dimensões / 5 = soma dos vigésimos / 100; metade para cima.
  const indice = completas === DIMENSOES.length ? Math.min(100, Math.max(0, Math.floor((somaDosVigesimos + 50) / 100))) : null;
  return { dimensoes, indice, provisorio: validas < CODIGOS_DOS_ITENS.length, validas, respondidas };
}

export function faixaDoIndice(indice: number, faixas: readonly Faixa[]): Faixa | null {
  return faixas.find((faixa) => indice >= faixa.de && indice <= faixa.ate) ?? null;
}

export interface PlanoDeAcao {
  /** Uma ou duas dimensões, da mais urgente para a seguinte. */
  prioridades: Dimensao[];
  /** Por que estas dimensões, em uma frase. */
  motivo: string;
  /** Houve empate decidido pela ordem do método. */
  empate: boolean;
}

const ORDEM_DO_METODO = 'Identidade, Narrativa, Performance, Influência e Autoridade';

function listaEmTexto(itens: readonly string[]): string {
  if (itens.length <= 1) return itens.join('');
  return `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}`;
}

/**
 * Plano automático: as 1 ou 2 dimensões de nota mais baixa. Em empate, a
 * ordem do método (Identidade, Narrativa, Performance, Influência,
 * Autoridade); a pessoa pode trocar a prioridade de acordo com a meta dela.
 */
export function planoDeAcao(resultado: ResultadoDoIndice): PlanoDeAcao | null {
  const calculadas = resultado.dimensoes
    .filter((dimensao): dimensao is NotaDaDimensao & { nota: number; notaExibida: number } => dimensao.nota !== null)
    .map((dimensao) => ({ ...dimensao, ordem: DIMENSOES.indexOf(dimensao.dimensao) }))
    .sort((a, b) => a.nota - b.nota || a.ordem - b.ordem);
  const [primeira, segunda] = calculadas;
  if (!primeira) return null;
  const prioridades = segunda ? [primeira, segunda] : [primeira];

  const empatadas = calculadas.filter((dimensao) => dimensao.nota === primeira.nota);
  const empateNaSegunda = segunda !== undefined && calculadas.filter((dimensao) => dimensao.nota === segunda.nota).length > 1;
  const empate = empatadas.length > 1 || empateNaSegunda;

  let motivo: string;
  if (empatadas.length > 1) {
    motivo = `${listaEmTexto(empatadas.map((dimensao) => dimensao.dimensao))} empataram com a nota mais baixa (${primeira.notaExibida}).`;
  } else {
    motivo = `${primeira.dimensao} teve a nota mais baixa (${primeira.notaExibida})`;
    motivo += segunda ? `, seguida de ${segunda.dimensao} (${segunda.notaExibida}).` : '.';
  }
  if (empate) motivo += ` No empate, vale a ordem do método: ${ORDEM_DO_METODO}.`;
  return { prioridades: prioridades.map((dimensao) => dimensao.dimensao), motivo, empate };
}

/** Os itens de resposta mais baixa numa dimensão (até dois), para dar foco ao treino. */
export function itensMaisBaixos(respostas: Respostas, dimensao: Dimensao, quantos = 2): string[] {
  // Resposta 5 já é consistência: não entra como foco. Em empate, fica a ordem dos itens.
  return ITENS_DA_DIMENSAO[dimensao]
    .map((codigo) => ({ codigo, resposta: respostas[codigo] }))
    .filter(
      (item): item is { codigo: string; resposta: 1 | 2 | 3 | 4 } => typeof item.resposta === 'number' && item.resposta <= 4,
    )
    .sort((a, b) => a.resposta - b.resposta)
    .slice(0, quantos)
    .map((item) => item.codigo);
}

export interface Comparacao {
  indice: number | null;
  dimensoes: { dimensao: Dimensao; diferenca: number | null }[];
}

/** Diferença entre duas aplicações (atual menos anterior), só onde as duas têm nota. */
export function compararResultados(anterior: ResultadoDoIndice, atual: ResultadoDoIndice): Comparacao {
  return {
    indice: anterior.indice !== null && atual.indice !== null ? atual.indice - anterior.indice : null,
    dimensoes: DIMENSOES.map((dimensao, posicao) => {
      const antes = anterior.dimensoes[posicao]?.notaExibida ?? null;
      const depois = atual.dimensoes[posicao]?.notaExibida ?? null;
      return { dimensao, diferenca: antes !== null && depois !== null ? depois - antes : null };
    }),
  };
}

/** Respostas de contexto: texto até 3000 caracteres ou lista de opções. */
export function limparRespostaDeContexto(valor: unknown): RespostaDeContexto | null {
  if (typeof valor === 'string') {
    const texto = valor.replace(/\r\n?/g, '\n').trim();
    return texto ? texto.slice(0, 3000) : null;
  }
  if (Array.isArray(valor)) {
    const opcoes = [...new Set(valor.filter((item): item is string => typeof item === 'string').map((item) => item.trim()))]
      .filter(Boolean)
      .slice(0, 20)
      .map((item) => item.slice(0, 200));
    return opcoes.length ? opcoes : null;
  }
  return null;
}
