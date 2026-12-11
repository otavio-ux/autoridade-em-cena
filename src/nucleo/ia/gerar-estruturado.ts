import type { z } from 'zod';
import type { NivelDeEsforco } from './config';
import { calcularCustoUsd } from './custos';
import { ErroDeGeracao, type CodigoDeErro } from './erros';
import { USO_ZERADO, somarUso, type BlocoDeTexto, type ProvedorDeIA, type RespostaDoProvedor, type UsoDeTokens } from './tipos';

/**
 * Geração com saída estruturada, validação e pedido de correção.
 *
 * Fluxo de cada geração:
 * 1. chama o provedor;
 * 2. confere se a resposta veio completa e sem recusa;
 * 3. valida o formato (estrutura, tamanhos, opções permitidas);
 * 4. roda as conferências de conteúdo informadas em `verificar`;
 * 5. se algo reprovar, devolve os problemas ao modelo e pede correção;
 * 6. se continuar reprovando, falha com o consumo acumulado registrado.
 */

export interface Conferencia {
  /** Problemas que exigem correção. */
  erros: string[];
  /** Pontos de atenção registrados para o suporte, sem bloquear. */
  avisos: string[];
}

export interface PedidoDeGeracao<T> {
  /** Nome curto para registros, por exemplo "dna_parte_a". */
  rotulo: string;
  modelo: string;
  esforco: NivelDeEsforco;
  maxTokens: number;
  sistema: BlocoDeTexto[];
  mensagem: BlocoDeTexto[];
  esquema: z.ZodType<T>;
  verificar?: (dados: T) => Conferencia;
  /** Quantos pedidos de correção fazer antes de desistir. Padrão: 1. */
  maxReparos?: number;
}

export interface ResultadoDeGeracao<T> {
  dados: T;
  uso: UsoDeTokens;
  /** Custo estimado em dólares, ou null se o modelo não está na tabela de preços. */
  custoUsd: number | null;
  modelo: string;
  /** Quantas chamadas ao provedor foram necessárias. */
  chamadas: number;
  avisos: string[];
  idsDasRequisicoes: string[];
}

/** Teto de segurança para o aumento automático de espaço quando a resposta é cortada. */
const TETO_DE_TOKENS = 48_000;
const LIMITE_DA_TENTATIVA_ANTERIOR = 60_000;
const MAXIMO_DE_PROBLEMAS_LISTADOS = 15;

type Analise<T> = { ok: true; dados: T } | { ok: false; erros: string[] };

function descreverProblema(problema: z.core.$ZodIssue): string {
  const caminho = problema.path.length > 0 ? problema.path.join('.') : '(raiz)';
  const dados = problema as unknown as Record<string, unknown>;
  switch (problema.code) {
    case 'too_big':
      return `${caminho}: acima do limite (máximo ${String(dados.maximum)}${dados.origin === 'string' ? ' caracteres' : dados.origin === 'array' ? ' itens' : ''}).`;
    case 'too_small':
      return `${caminho}: abaixo do mínimo (mínimo ${String(dados.minimum)}${dados.origin === 'string' ? ' caractere' : dados.origin === 'array' ? ' item' : ''}).`;
    case 'invalid_type':
      return `${caminho}: campo ausente ou com tipo errado (esperado ${String(dados.expected)}).`;
    case 'invalid_value':
      return `${caminho}: valor fora das opções permitidas (${Array.isArray(dados.values) ? dados.values.join(', ') : ''}).`;
    case 'unrecognized_keys':
      return `${caminho}: campos que não existem na estrutura.`;
    default:
      return `${caminho}: ${problema.message}`;
  }
}

function extrairJson(texto: string): string {
  const limpo = texto.trim();
  const cercado = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(limpo);
  if (cercado?.[1]) return cercado[1];
  // Sem cerca: aceita uma frase antes ou depois do objeto, mas não dois objetos.
  const inicio = limpo.indexOf('{');
  const fim = limpo.lastIndexOf('}');
  return inicio > 0 && fim > inicio ? limpo.slice(inicio, fim + 1) : limpo;
}

/** Lê o texto devolvido pelo modelo e valida contra a estrutura esperada. */
export function analisarSaida<T>(texto: string, esquema: z.ZodType<T>): Analise<T> {
  let bruto: unknown;
  try {
    bruto = JSON.parse(extrairJson(texto));
  } catch {
    return { ok: false, erros: ['A resposta não é um JSON válido.'] };
  }
  const analise = esquema.safeParse(bruto);
  if (analise.success) return { ok: true, dados: analise.data };
  const problemas = analise.error.issues;
  const erros = problemas.slice(0, MAXIMO_DE_PROBLEMAS_LISTADOS).map(descreverProblema);
  if (problemas.length > MAXIMO_DE_PROBLEMAS_LISTADOS) {
    erros.push(`E mais ${problemas.length - MAXIMO_DE_PROBLEMAS_LISTADOS} problemas do mesmo tipo.`);
  }
  return { ok: false, erros };
}

function blocoDeReparo(respostaAnterior: string, erros: string[]): BlocoDeTexto {
  const anterior =
    respostaAnterior.length > LIMITE_DA_TENTATIVA_ANTERIOR
      ? `${respostaAnterior.slice(0, LIMITE_DA_TENTATIVA_ANTERIOR)}\n[trecho final omitido]`
      : respostaAnterior;
  return {
    texto: [
      '<tentativa_anterior>',
      anterior,
      '</tentativa_anterior>',
      '<problemas_encontrados>',
      ...erros.map((erro) => `- ${erro}`),
      '</problemas_encontrados>',
      'A tentativa anterior foi reprovada na validação automática. Gere novamente o objeto completo, mantendo o que estava correto e corrigindo todos os problemas listados. Não explique as correções.',
    ].join('\n'),
  };
}

export async function gerarEstruturado<T>(provedor: ProvedorDeIA, pedido: PedidoDeGeracao<T>): Promise<ResultadoDeGeracao<T>> {
  const maxReparos = pedido.maxReparos ?? 1;
  const idsDasRequisicoes: string[] = [];
  let uso: UsoDeTokens = { ...USO_ZERADO };
  let chamadas = 0;
  let modeloUsado = pedido.modelo;
  let maxTokens = pedido.maxTokens;
  let reparo: BlocoDeTexto | null = null;
  let ultimosErros: string[] = [];
  let codigoFinal: CodigoDeErro = 'saida_invalida';

  for (let tentativa = 0; tentativa <= maxReparos; tentativa += 1) {
    let resposta: RespostaDoProvedor;
    try {
      resposta = await provedor.gerar({
        modelo: pedido.modelo,
        esforco: pedido.esforco,
        maxTokens,
        sistema: pedido.sistema,
        mensagem: reparo ? [...pedido.mensagem, reparo] : pedido.mensagem,
        esquema: pedido.esquema,
      });
    } catch (erro) {
      const custo = calcularCustoUsd(uso, modeloUsado);
      if (erro instanceof ErroDeGeracao) throw erro.comConsumo(somarUso(uso, erro.uso), custo);
      throw new ErroDeGeracao('falha_do_provedor', {
        detalhes: [erro instanceof Error ? erro.name : 'erro desconhecido'],
        uso,
        custoUsd: custo,
        podeTentarDeNovo: true,
      });
    }

    chamadas += 1;
    uso = somarUso(uso, resposta.uso);
    modeloUsado = resposta.modelo || pedido.modelo;
    if (resposta.idDaRequisicao) idsDasRequisicoes.push(resposta.idDaRequisicao);

    if (resposta.motivoDeParada === 'recusa') {
      throw new ErroDeGeracao('recusa', {
        detalhes: [`${pedido.rotulo}: recusa do modelo`],
        uso,
        custoUsd: calcularCustoUsd(uso, modeloUsado),
        podeTentarDeNovo: false,
      });
    }

    if (resposta.motivoDeParada === 'limite_de_tokens') {
      // Resposta cortada não tem conserto: refaz do zero com mais espaço.
      codigoFinal = 'resposta_cortada';
      ultimosErros = [`${pedido.rotulo}: resposta interrompida com teto de ${maxTokens} tokens`];
      maxTokens = Math.min(Math.ceil(maxTokens * 1.5), Math.max(TETO_DE_TOKENS, pedido.maxTokens));
      reparo = null;
      continue;
    }

    codigoFinal = 'saida_invalida';
    const analise = analisarSaida(resposta.texto, pedido.esquema);
    if (analise.ok) {
      const conferencia = pedido.verificar?.(analise.dados) ?? { erros: [], avisos: [] };
      if (conferencia.erros.length === 0) {
        const avisos = [...conferencia.avisos];
        if (!resposta.saidaEstruturada) {
          avisos.push(
            `${pedido.rotulo}: a API recusou a estrutura por complexidade e a resposta veio pelo modo alternativo. Avaliar a simplificação da estrutura.`,
          );
        }
        return {
          dados: analise.dados,
          uso,
          custoUsd: calcularCustoUsd(uso, modeloUsado),
          modelo: modeloUsado,
          chamadas,
          avisos,
          idsDasRequisicoes,
        };
      }
      ultimosErros = conferencia.erros;
    } else {
      ultimosErros = analise.erros;
    }
    reparo = blocoDeReparo(resposta.texto, ultimosErros);
  }

  throw new ErroDeGeracao(codigoFinal, {
    detalhes: ultimosErros,
    uso,
    custoUsd: calcularCustoUsd(uso, modeloUsado),
    podeTentarDeNovo: true,
  });
}
