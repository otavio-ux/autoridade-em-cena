import { describe, expect, it } from 'vitest';
import {
  calcularIndice,
  CODIGOS_DOS_ITENS,
  compararResultados,
  DIMENSOES,
  faixaDoIndice,
  ITENS_DA_DIMENSAO,
  itensMaisBaixos,
  limparRespostaDeContexto,
  planoDeAcao,
  type Dimensao,
  type RespostaDoItem,
  type Respostas,
} from '@/src/nucleo/indice';

const FAIXAS = [
  { de: 0, ate: 39, nome: 'Comunicação em construção', significado: '' },
  { de: 40, ate: 59, nome: 'Comunicação em desenvolvimento', significado: '' },
  { de: 60, ate: 79, nome: 'Comunicação estruturada', significado: '' },
  { de: 80, ate: 100, nome: 'Comunicação consolidada', significado: '' },
];

const todas = (resposta: RespostaDoItem): Respostas => Object.fromEntries(CODIGOS_DOS_ITENS.map((codigo) => [codigo, resposta]));

/** Respostas por dimensão, na ordem I1..I5 etc. */
function respostas(porDimensao: Partial<Record<Dimensao, (RespostaDoItem | undefined)[]>>): Respostas {
  const resultado: Respostas = {};
  for (const dimensao of DIMENSOES) {
    (porDimensao[dimensao] ?? []).forEach((resposta, indice) => {
      if (resposta !== undefined) resultado[ITENS_DA_DIMENSAO[dimensao][indice]!] = resposta;
    });
  }
  return resultado;
}

/** Conta independente, com frações exatas, para conferir o cálculo. */
function indiceDeReferencia(entrada: Respostas): number | null {
  let numerador = 0n;
  let denominador = 1n;
  for (const dimensao of DIMENSOES) {
    const validas = ITENS_DA_DIMENSAO[dimensao]
      .map((codigo) => entrada[codigo])
      .filter((valor): valor is 1 | 2 | 3 | 4 | 5 => typeof valor === 'number');
    if (validas.length < 4) return null;
    const soma = BigInt(validas.reduce((total, valor) => total + (valor - 1) * 25, 0));
    // numerador/denominador += soma / (validas × 5)
    const parcela = BigInt(validas.length * 5);
    numerador = numerador * parcela + soma * denominador;
    denominador *= parcela;
  }
  // metade para cima: floor(x + 1/2)
  return Number((2n * numerador + denominador) / (2n * denominador));
}

describe('Índice de Comunicação: testes de aceitação do Documento-Mestre (B.3)', () => {
  it('25 respostas 1 → índice 0; 25 respostas 5 → índice 100; todas 3 → índice 50', () => {
    expect(calcularIndice(todas(1)).indice).toBe(0);
    expect(calcularIndice(todas(5)).indice).toBe(100);
    expect(calcularIndice(todas(3)).indice).toBe(50);
    expect(calcularIndice(todas(3))).toMatchObject({ provisorio: false, validas: 25, respondidas: 25 });
  });

  it('faixas exibidas corretamente nas fronteiras 39/40, 59/60 e 79/80', () => {
    const nomes = [0, 39, 40, 59, 60, 79, 80, 100].map((indice) => faixaDoIndice(indice, FAIXAS)?.nome);
    expect(nomes).toEqual([
      'Comunicação em construção',
      'Comunicação em construção',
      'Comunicação em desenvolvimento',
      'Comunicação em desenvolvimento',
      'Comunicação estruturada',
      'Comunicação estruturada',
      'Comunicação consolidada',
      'Comunicação consolidada',
    ]);
  });

  it('chega a cada fronteira com respostas reais e cai na faixa certa', () => {
    // Com as 25 respostas válidas, o índice é a soma de (r − 1): monta respostas com a soma exata.
    for (const alvo of [39, 40, 59, 60, 79, 80]) {
      const base = Math.floor(alvo / 25);
      const resto = alvo % 25;
      const entrada: Respostas = Object.fromEntries(
        CODIGOS_DOS_ITENS.map((codigo, posicao) => [codigo, (base + (posicao < resto ? 1 : 0) + 1) as RespostaDoItem]),
      );
      const indice = calcularIndice(entrada).indice;
      expect(indice, `alvo ${alvo}`).toBe(alvo);
      const esperada =
        alvo <= 39
          ? 'Comunicação em construção'
          : alvo <= 59
            ? 'Comunicação em desenvolvimento'
            : alvo <= 79
              ? 'Comunicação estruturada'
              : 'Comunicação consolidada';
      expect(faixaDoIndice(indice!, FAIXAS)?.nome, `índice ${alvo}`).toBe(esperada);
    }
  });

  it('exemplo do documento: I 75, N 50, P 40, F 65, A 70 → índice 60, prioridade Performance e depois Narrativa', () => {
    const entrada = respostas({
      Identidade: [4, 4, 4, 4, 4], // 75
      Narrativa: [3, 3, 3, 3, 3], // 50
      Performance: [3, 3, 2, 2, 4], // (50+50+25+25+75)/5 = 45... ajustado abaixo
      Influência: [4, 4, 3, 3, 4], // (75+75+50+50+75)/5 = 65
      Autoridade: [4, 4, 4, 3, 4], // (75+75+75+50+75)/5 = 70
    });
    entrada.P1 = 3; // 50
    entrada.P2 = 2; // 25
    entrada.P3 = 2; // 25
    entrada.P4 = 3; // 50
    entrada.P5 = 3; // 50 → média 40
    const resultado = calcularIndice(entrada);
    expect(resultado.dimensoes.map((dimensao) => dimensao.nota)).toEqual([75, 50, 40, 65, 70]);
    expect(resultado.indice).toBe(60);
    expect(faixaDoIndice(60, FAIXAS)?.nome).toBe('Comunicação estruturada');
    expect(planoDeAcao(resultado)).toEqual({
      prioridades: ['Performance', 'Narrativa'],
      motivo: 'Performance teve a nota mais baixa (40), seguida de Narrativa (50).',
      empate: false,
    });
  });

  it('diagnóstico parcial: com 4 válidas a dimensão é parcial; com 3, não é calculada e não há índice', () => {
    const quatro = { ...todas(3), I5: 'na' as const };
    const comQuatro = calcularIndice(quatro);
    expect(comQuatro.dimensoes[0]).toMatchObject({ dimensao: 'Identidade', nota: 50, validas: 4, respondidas: 5, parcial: true });
    expect(comQuatro.indice).toBe(50);
    expect(comQuatro.provisorio).toBe(true);

    const tres = { ...todas(3), I4: 'na' as const, I5: undefined };
    const comTres = calcularIndice(tres);
    expect(comTres.dimensoes[0]).toMatchObject({ nota: null, notaExibida: null, validas: 3, parcial: false });
    expect(comTres.indice).toBeNull();
  });

  it('"não se aplica" não vira zero', () => {
    // Quatro respostas 5 e um "não se aplica": 100, não 80.
    const entrada = { ...todas(5), A3: 'na' as const };
    expect(calcularIndice(entrada).dimensoes[4]).toMatchObject({ nota: 100, parcial: true });
    expect(calcularIndice(entrada).indice).toBe(100);
  });

  it('a nota vem só dos 25 indicadores: respostas de contexto não mudam o índice', () => {
    const base = todas(4);
    const comContexto = { ...base, D01: 'Consultoria financeira', D03: ['vendas'], D06: '4+/semana' };
    expect(calcularIndice(comContexto)).toEqual(calcularIndice(base));
  });

  it('sem arredondar no meio: dimensões parciais com fração somam certo', () => {
    // Identidade com 4 válidas (2,2,2,3) = (25+25+25+50)/4 = 31,25
    const entrada = respostas({
      Identidade: [2, 2, 2, 3, 'na'],
      Narrativa: [3, 3, 3, 3, 3],
      Performance: [3, 3, 3, 3, 3],
      Influência: [3, 3, 3, 3, 3],
      Autoridade: [3, 3, 3, 3, 3],
    });
    const resultado = calcularIndice(entrada);
    expect(resultado.dimensoes[0]).toMatchObject({ nota: 31.25, notaExibida: 31, parcial: true });
    // (31,25 + 50 × 4) / 5 = 46,25 → 46
    expect(resultado.indice).toBe(46);
  });

  it('confere o cálculo com uma conta independente em 5.000 combinações, inclusive "não se aplica" e ausentes', () => {
    const opcoes: (RespostaDoItem | undefined)[] = [1, 2, 3, 4, 5, 'na', undefined];
    let estado = 7;
    const sorteio = () => {
      estado = (estado * 48271) % 2147483647;
      // ausentes e "não se aplica" mais raros, para haver índices calculáveis
      const fatia = estado % 100;
      return fatia < 6 ? opcoes[5] : fatia < 10 ? opcoes[6] : opcoes[fatia % 5];
    };
    let calculaveis = 0;
    for (let rodada = 0; rodada < 5000; rodada += 1) {
      const entrada: Respostas = {};
      for (const codigo of CODIGOS_DOS_ITENS) {
        const resposta = sorteio();
        if (resposta !== undefined) entrada[codigo] = resposta;
      }
      const esperado = indiceDeReferencia(entrada);
      expect(calcularIndice(entrada).indice).toBe(esperado);
      if (esperado !== null) calculaveis += 1;
    }
    expect(calculaveis).toBeGreaterThan(500);
  });

  it('ignora respostas fora da escala', () => {
    const entrada = { ...todas(3), I1: 7, I2: 0, I3: '3' } as unknown as Respostas;
    expect(calcularIndice(entrada).dimensoes[0]).toMatchObject({ validas: 2, nota: null });
  });
});

describe('plano de ação automático', () => {
  it('empate: segue a ordem do método e avisa', () => {
    const entrada = respostas({
      Identidade: [4, 4, 4, 4, 4],
      Narrativa: [2, 2, 2, 2, 2],
      Performance: [4, 4, 4, 4, 4],
      Influência: [2, 2, 2, 2, 2],
      Autoridade: [5, 5, 5, 5, 5],
    });
    expect(planoDeAcao(calcularIndice(entrada))).toEqual({
      prioridades: ['Narrativa', 'Influência'],
      motivo:
        'Narrativa e Influência empataram com a nota mais baixa (25). No empate, vale a ordem do método: Identidade, Narrativa, Performance, Influência e Autoridade.',
      empate: true,
    });
  });

  it('empate na segunda posição também segue a ordem do método', () => {
    const entrada = respostas({
      Identidade: [4, 4, 4, 4, 4],
      Narrativa: [4, 4, 4, 4, 4],
      Performance: [2, 2, 2, 2, 2],
      Influência: [5, 5, 5, 5, 5],
      Autoridade: [5, 5, 5, 5, 5],
    });
    const plano = planoDeAcao(calcularIndice(entrada));
    expect(plano?.prioridades).toEqual(['Performance', 'Identidade']);
    expect(plano?.empate).toBe(true);
  });

  it('sem nenhuma dimensão calculável, não há plano; com uma só, uma prioridade', () => {
    expect(planoDeAcao(calcularIndice({}))).toBeNull();
    const plano = planoDeAcao(calcularIndice(respostas({ Autoridade: [2, 3, 3, 3, 3] })));
    expect(plano).toEqual({ prioridades: ['Autoridade'], motivo: 'Autoridade teve a nota mais baixa (45).', empate: false });
  });

  it('itens de resposta mais baixa da dimensão, sem incluir os 5', () => {
    const entrada = respostas({ Performance: [4, 2, 5, 2, 3] });
    expect(itensMaisBaixos(entrada, 'Performance')).toEqual(['P2', 'P4']);
    expect(itensMaisBaixos(respostas({ Performance: [5, 5, 5, 5, 'na'] }), 'Performance')).toEqual([]);
  });
});

describe('reavaliação e respostas de contexto', () => {
  it('compara duas aplicações só onde as duas têm nota', () => {
    const antes = calcularIndice(todas(3));
    const depois = calcularIndice({ ...todas(4), N1: undefined, N2: undefined });
    const comparacao = compararResultados(antes, depois);
    expect(comparacao.indice).toBeNull();
    expect(comparacao.dimensoes).toEqual([
      { dimensao: 'Identidade', diferenca: 25 },
      { dimensao: 'Narrativa', diferenca: null },
      { dimensao: 'Performance', diferenca: 25 },
      { dimensao: 'Influência', diferenca: 25 },
      { dimensao: 'Autoridade', diferenca: 25 },
    ]);
  });

  it('limpa respostas de contexto: texto, opções sem repetição e vazios', () => {
    expect(limparRespostaDeContexto('  Consultoria \r\n financeira ')).toBe('Consultoria \n financeira');
    expect(limparRespostaDeContexto('   ')).toBeNull();
    expect(limparRespostaDeContexto(['vendas', ' vendas', 'reunião', 3])).toEqual(['vendas', 'reunião']);
    expect(limparRespostaDeContexto([])).toBeNull();
    expect(limparRespostaDeContexto('a'.repeat(4000))).toHaveLength(3000);
  });
});
