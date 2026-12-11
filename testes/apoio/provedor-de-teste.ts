import { lerConfiguracaoDeIA, type ConfiguracaoDeIA } from '../../src/nucleo/ia/config';
import type { DependenciasDeIA, PedidoAoProvedor, ProvedorDeIA, RespostaDoProvedor, UsoDeTokens } from '../../src/nucleo/ia';

/**
 * Provedor de IA para testes automatizados. Não chama nenhum serviço externo:
 * devolve as respostas programadas pelo teste e registra o que recebeu.
 * Serve para testar o comportamento do NOSSO código (validação, correção,
 * custos, limites). A qualidade real das gerações só pode ser avaliada com
 * chamadas reais, pelo script `npm run exemplo`.
 */

type Programada = RespostaDoProvedor | Error | ((pedido: PedidoAoProvedor) => RespostaDoProvedor | Promise<RespostaDoProvedor>);

export const USO_PADRAO: UsoDeTokens = { entrada: 1000, saida: 500, cacheEscrita: 0, cacheLeitura: 0 };

export function resposta(dados: unknown, extras: Partial<RespostaDoProvedor> = {}): RespostaDoProvedor {
  return {
    texto: typeof dados === 'string' ? dados : JSON.stringify(dados),
    motivoDeParada: 'concluida',
    uso: { ...USO_PADRAO },
    modelo: 'claude-sonnet-5-5',
    idDaRequisicao: null,
    saidaEstruturada: true,
    ...extras,
  };
}

export class ProvedorDeTeste implements ProvedorDeIA {
  readonly nome = 'teste';
  readonly chamadas: PedidoAoProvedor[] = [];
  /** Maior número de chamadas simultâneas observado. */
  picoDeSimultaneas = 0;
  private emAndamento = 0;
  private readonly fila: Programada[] = [];
  private padrao: Programada | null = null;

  /** Programa as próximas respostas, na ordem. */
  enfileirar(...respostas: Programada[]): this {
    this.fila.push(...respostas);
    return this;
  }

  /** Resposta usada quando a fila acaba. */
  responderSempre(programada: Programada): this {
    this.padrao = programada;
    return this;
  }

  async gerar(pedido: PedidoAoProvedor): Promise<RespostaDoProvedor> {
    this.chamadas.push(pedido);
    this.emAndamento += 1;
    this.picoDeSimultaneas = Math.max(this.picoDeSimultaneas, this.emAndamento);
    try {
      const programada = this.fila.shift() ?? this.padrao;
      if (!programada) throw new Error('ProvedorDeTeste: nenhuma resposta programada.');
      if (programada instanceof Error) throw programada;
      if (typeof programada === 'function') return await programada(pedido);
      return programada;
    } finally {
      this.emAndamento -= 1;
    }
  }

  /** Texto completo das instruções fixas recebidas em uma chamada. */
  sistemaDa(chamada: number): string {
    return (this.chamadas[chamada]?.sistema ?? []).map((bloco) => bloco.texto).join('\n');
  }

  /** Texto completo da mensagem (tarefa e dados do cliente) recebida em uma chamada. */
  mensagemDa(chamada: number): string {
    return (this.chamadas[chamada]?.mensagem ?? []).map((bloco) => bloco.texto).join('\n');
  }
}

export function configDeTeste(ajustes: Partial<ConfiguracaoDeIA> = {}): ConfiguracaoDeIA {
  return { ...lerConfiguracaoDeIA({}), ...ajustes };
}

export function dependenciasDeTeste(provedor: ProvedorDeTeste, ajustes: Partial<ConfiguracaoDeIA> = {}): DependenciasDeIA {
  return { provedor, config: configDeTeste(ajustes) };
}

export function esperar(ms: number): Promise<void> {
  return new Promise((resolver) => setTimeout(resolver, ms));
}
