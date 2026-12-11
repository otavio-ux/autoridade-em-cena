import { USO_ZERADO, type UsoDeTokens } from './tipos';

export type CodigoDeErro =
  /** Chave ausente, modelo inexistente ou pedido recusado pela API. Exige ajuste nosso. */
  | 'configuracao'
  /** Rede, sobrecarga ou limite de requisições. Costuma passar ao tentar de novo. */
  | 'falha_do_provedor'
  /** O modelo se recusou a responder. */
  | 'recusa'
  /** A resposta bateu no teto de tamanho mesmo depois de ampliarmos o espaço. */
  | 'resposta_cortada'
  /** A resposta reprovou na validação mesmo depois dos pedidos de correção. */
  | 'saida_invalida'
  /** Já existe uma geração idêntica em curso. */
  | 'em_andamento'
  /** A pessoa usou todas as gerações incluídas nesta etapa. */
  | 'limite_atingido'
  /** O orçamento mensal de IA da plataforma acabou. */
  | 'orcamento_esgotado'
  /** Muitas falhas seguidas no mesmo item. Exige análise do suporte. */
  | 'limite_de_tentativas';

interface OpcoesDoErro {
  detalhes?: string[];
  uso?: UsoDeTokens;
  custoUsd?: number | null;
  podeTentarDeNovo?: boolean;
}

const MENSAGENS_TECNICAS: Record<CodigoDeErro, string> = {
  configuracao: 'A integração com a IA está mal configurada.',
  falha_do_provedor: 'O provedor de IA não respondeu.',
  recusa: 'O modelo se recusou a gerar o conteúdo.',
  resposta_cortada: 'A resposta ultrapassou o teto de tamanho.',
  saida_invalida: 'A resposta não passou na validação.',
  em_andamento: 'Já existe uma geração igual em andamento.',
  limite_atingido: 'O limite de gerações da etapa foi atingido.',
  orcamento_esgotado: 'O orçamento mensal de IA acabou.',
  limite_de_tentativas: 'O limite de tentativas automáticas foi atingido.',
};

/**
 * Erro de geração. Carrega o consumo acumulado até a falha, para que o custo
 * seja registrado mesmo quando nada foi entregue ao cliente.
 *
 * `detalhes` serve para diagnóstico interno e nunca deve conter textos
 * escritos pela pessoa ou dados pessoais.
 */
export class ErroDeGeracao extends Error {
  readonly codigo: CodigoDeErro;
  readonly detalhes: string[];
  readonly uso: UsoDeTokens;
  readonly custoUsd: number | null;
  readonly podeTentarDeNovo: boolean;

  constructor(codigo: CodigoDeErro, opcoes: OpcoesDoErro = {}) {
    super(MENSAGENS_TECNICAS[codigo]);
    this.name = 'ErroDeGeracao';
    this.codigo = codigo;
    this.detalhes = opcoes.detalhes ?? [];
    this.uso = opcoes.uso ?? { ...USO_ZERADO };
    this.custoUsd = opcoes.custoUsd ?? null;
    this.podeTentarDeNovo = opcoes.podeTentarDeNovo ?? false;
  }

  /** Cópia do erro com o consumo acumulado de todas as tentativas. */
  comConsumo(uso: UsoDeTokens, custoUsd: number | null): ErroDeGeracao {
    return new ErroDeGeracao(this.codigo, {
      detalhes: this.detalhes,
      uso,
      custoUsd,
      podeTentarDeNovo: this.podeTentarDeNovo,
    });
  }
}

const MENSAGENS_PARA_O_CLIENTE: Record<CodigoDeErro, string> = {
  configuracao:
    'Não conseguimos gerar agora por um problema do nosso lado. A equipe já foi avisada, e esta tentativa não foi descontada.',
  falha_do_provedor:
    'O serviço de inteligência artificial está instável neste momento. Tente de novo em alguns minutos. Esta tentativa não foi descontada.',
  recusa:
    'Não foi possível gerar este conteúdo com as informações enviadas. Revise as suas respostas e tente de novo. Esta tentativa não foi descontada.',
  resposta_cortada: 'A geração ficou incompleta e foi descartada. Tente de novo. Esta tentativa não foi descontada.',
  saida_invalida:
    'O conteúdo gerado não passou no nosso controle de qualidade e foi descartado. Tente de novo. Esta tentativa não foi descontada.',
  em_andamento: 'Esta geração já está em andamento. Aguarde terminar antes de pedir de novo.',
  limite_atingido: 'Você já usou todas as gerações desta etapa. O que foi gerado continua disponível, e você pode editar à mão.',
  orcamento_esgotado:
    'A geração com IA está pausada no momento. Tente de novo mais tarde; o que você já salvou continua disponível.',
  limite_de_tentativas: 'Tivemos falhas repetidas nesta geração. A equipe já foi avisada e vai verificar o que aconteceu.',
};

/** Texto seguro para mostrar ao cliente, sem detalhes internos. */
export function mensagemParaOCliente(erro: unknown): string {
  if (erro instanceof ErroDeGeracao) return MENSAGENS_PARA_O_CLIENTE[erro.codigo];
  return 'Algo não saiu como esperado. Tente novamente em alguns minutos.';
}
