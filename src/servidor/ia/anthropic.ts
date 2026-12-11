import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { ErroDeGeracao } from '../../nucleo/ia/erros';
import { instrucaoDeFormato } from '../../nucleo/ia/formato';
import type { BlocoDeTexto, MotivoDeParada, PedidoAoProvedor, ProvedorDeIA, RespostaDoProvedor } from '../../nucleo/ia/tipos';

/**
 * Provedor de IA da Anthropic (Claude).
 *
 * SOMENTE SERVIDOR. A chave fica em ANTHROPIC_API_KEY, sem o prefixo
 * NEXT_PUBLIC_; o 'server-only' impede este arquivo de ir para o navegador.
 * (Copiado do núcleo de IA da Equipe de Marketing IA, já em produção.)
 *
 * Decisões conferidas na documentação oficial em 30/11/2026:
 * - saída estruturada pelo campo `output_config.format` (JSON Schema), que
 *   funciona com o raciocínio do modelo ligado;
 * - o auxiliar `zodOutputFormat` do SDK adapta a estrutura às regras da API
 *   (limites de tamanho viram texto na descrição dos campos); a validação
 *   rígida é feita depois, pelo nosso código;
 * - o custo e a profundidade do raciocínio são controlados por
 *   `output_config.effort`;
 * - não enviamos `temperature`: não confirmamos na documentação se o
 *   parâmetro é aceito com o raciocínio ligado, e o esforço já regula o
 *   comportamento do modelo;
 * - a resposta é recebida em fluxo (streaming) para não depender de uma
 *   conexão parada durante gerações longas.
 *
 * Plano B para estruturas grandes: a API pode recusar uma estrutura com o
 * erro "Schema is too complex for compilation". Se isso acontecer, o
 * provedor refaz o pedido sem a garantia de formato da API, enviando a
 * estrutura como instrução, e segue normalmente. A validação e o pedido de
 * correção continuam valendo, porque são feitos pelo nosso código.
 */

export interface OpcoesDoProvedorAnthropic {
  chaveDeApi?: string;
  /** Tempo máximo por chamada, em milissegundos. */
  tempoLimiteMs?: number;
  /** Novas tentativas automáticas do SDK em falhas de rede, sobrecarga e limite de requisições. */
  tentativasDeRede?: number;
  /** Informa quantos caracteres da resposta já chegaram, para mostrar o andamento. */
  aoEscrever?: (caracteres: number) => void;
  /** Interrompe a chamada (quem pediu desistiu, ou o tempo do servidor acabou). */
  sinal?: AbortSignal;
}

/**
 * Estruturas que a API já recusou por complexidade neste servidor. As
 * próximas chamadas com elas vão direto para o plano B, mesmo quando o
 * provedor é criado de novo a cada requisição.
 */
const estruturasRecusadas = new WeakSet<object>();

function paraBloco(bloco: BlocoDeTexto): Anthropic.TextBlockParam {
  return bloco.cache
    ? { type: 'text', text: bloco.texto, cache_control: { type: 'ephemeral' } }
    : { type: 'text', text: bloco.texto };
}

function motivoDeParada(motivo: Anthropic.Message['stop_reason']): MotivoDeParada {
  if (motivo === 'end_turn' || motivo === 'stop_sequence') return 'concluida';
  if (motivo === 'max_tokens' || motivo === 'model_context_window_exceeded') return 'limite_de_tokens';
  if (motivo === 'refusal') return 'recusa';
  return 'outro';
}

function resumir(texto: string): string {
  const limpo = texto.replace(/\s+/g, ' ').trim();
  return limpo.length > 300 ? `${limpo.slice(0, 300)}...` : limpo;
}

/** Erro da API indicando que a estrutura é complexa demais para a saída garantida. */
export function ehErroDeComplexidade(erro: unknown): boolean {
  return erro instanceof Anthropic.APIError && erro.status === 400 && /too complex|compilation|grammar/i.test(erro.message);
}

/** Converte erros do SDK em erros do produto, sem carregar conteúdo de clientes. */
export function converterErroDaAnthropic(erro: unknown): ErroDeGeracao {
  if (erro instanceof ErroDeGeracao) return erro;
  if (erro instanceof Anthropic.APIUserAbortError) {
    return new ErroDeGeracao('falha_do_provedor', { detalhes: ['chamada interrompida'], podeTentarDeNovo: true });
  }
  if (erro instanceof Anthropic.APIError) {
    const status: number | undefined = erro.status;
    const transitorio = status === undefined || status === 408 || status === 409 || status === 429 || status >= 500;
    return new ErroDeGeracao(transitorio ? 'falha_do_provedor' : 'configuracao', {
      detalhes: [`${erro.name}${status ? ` (${status})` : ''}: ${resumir(erro.message)}`],
      podeTentarDeNovo: transitorio,
    });
  }
  return new ErroDeGeracao('falha_do_provedor', {
    detalhes: [erro instanceof Error ? erro.name : 'erro desconhecido'],
    podeTentarDeNovo: true,
  });
}

/** Instrução usada no plano B, quando a API não garante o formato. */
export { instrucaoDeFormato };

export function criarProvedorAnthropic(opcoes: OpcoesDoProvedorAnthropic = {}): ProvedorDeIA {
  if (typeof window !== 'undefined') {
    throw new Error('O provedor de IA só pode ser usado no servidor.');
  }
  const chaveDeApi = opcoes.chaveDeApi ?? process.env.ANTHROPIC_API_KEY;
  if (!chaveDeApi) {
    throw new ErroDeGeracao('configuracao', { detalhes: ['ANTHROPIC_API_KEY não foi definida'] });
  }

  const cliente = new Anthropic({
    apiKey: chaveDeApi,
    timeout: opcoes.tempoLimiteMs ?? 240_000,
    maxRetries: opcoes.tentativasDeRede ?? 2,
  });

  async function chamar(pedido: PedidoAoProvedor, garantirFormato: boolean): Promise<RespostaDoProvedor> {
    // Só a estrutura segue para a API. A validação fica com o nosso código,
    // para que uma resposta fora do formato possa ser corrigida em vez de
    // virar um erro sem o registro do consumo.
    const { type, schema } = zodOutputFormat(pedido.esquema);
    const mensagem = garantirFormato ? pedido.mensagem : [...pedido.mensagem, instrucaoDeFormato(schema)];

    const fluxo = cliente.messages.stream(
      {
        model: pedido.modelo,
        max_tokens: pedido.maxTokens,
        system: pedido.sistema.map(paraBloco),
        messages: [{ role: 'user', content: mensagem.map(paraBloco) }],
        output_config: garantirFormato ? { effort: pedido.esforco, format: { type, schema } } : { effort: pedido.esforco },
      },
      opcoes.sinal ? { signal: opcoes.sinal } : undefined,
    );
    if (opcoes.aoEscrever) {
      const avisar = opcoes.aoEscrever;
      avisar(0);
      fluxo.on('text', (_trecho, acumulado) => avisar(acumulado.length));
    }
    const resposta = await fluxo.finalMessage();

    const texto = resposta.content
      .filter((bloco): bloco is Anthropic.TextBlock => bloco.type === 'text')
      .map((bloco) => bloco.text)
      .join('');

    return {
      texto,
      motivoDeParada: motivoDeParada(resposta.stop_reason),
      uso: {
        entrada: resposta.usage.input_tokens,
        saida: resposta.usage.output_tokens,
        cacheEscrita: resposta.usage.cache_creation_input_tokens ?? 0,
        cacheLeitura: resposta.usage.cache_read_input_tokens ?? 0,
      },
      modelo: resposta.model,
      idDaRequisicao: fluxo.request_id ?? null,
      saidaEstruturada: garantirFormato,
    };
  }

  return {
    nome: 'anthropic',

    async gerar(pedido: PedidoAoProvedor): Promise<RespostaDoProvedor> {
      try {
        if (estruturasRecusadas.has(pedido.esquema)) return await chamar(pedido, false);
        try {
          return await chamar(pedido, true);
        } catch (erro) {
          if (!ehErroDeComplexidade(erro)) throw erro;
          estruturasRecusadas.add(pedido.esquema);
          return await chamar(pedido, false);
        }
      } catch (erro) {
        throw converterErroDaAnthropic(erro);
      }
    },
  };
}
