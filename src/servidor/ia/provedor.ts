import 'server-only';
import { lerConfiguracaoDeIA, type ConfiguracaoDeIA } from '../../nucleo/ia/config';
import type { DependenciasDeIA, PedidoAoProvedor, ProvedorDeIA, RespostaDoProvedor } from '../../nucleo/ia/tipos';
import { PlanoGeradoSchema, type PlanoGerado } from '../../nucleo/autoridade/esquema';
import { DnaGeradoSchema, ITENS_DO_DNA, type DnaGerado } from '../../nucleo/dna/esquema';
import { DIMENSOES } from '../../nucleo/indice';
import { InterpretacaoSchema, type Interpretacao } from '../../nucleo/interpretacao/esquema';
import { modoDePrevia } from '../ambiente';
import { criarProvedorAnthropic } from './anthropic';

/**
 * Provedor de IA de cada ambiente: a Anthropic na Vercel; na prévia local
 * (que nunca liga na Vercel), respostas de exemplo marcadas como prévia,
 * só para ver as telas sem chave e sem custo.
 */
export function dependenciasDeIA(): DependenciasDeIA {
  const config: ConfiguracaoDeIA = lerConfiguracaoDeIA();
  if (modoDePrevia()) return { provedor: provedorDaPrevia, config };
  return { provedor: criarProvedorAnthropic({ tempoLimiteMs: config.tempoLimiteMs }), config };
}

function exemploDeInterpretacao(pedido: PedidoAoProvedor): Interpretacao {
  const mensagem = pedido.mensagem.map((bloco) => bloco.texto).join('\n');
  const prioridade = DIMENSOES.find((dimensao) => new RegExp(`prioridade_do_plano: ${dimensao}`).test(mensagem)) ?? 'Identidade';
  const notas = DIMENSOES.map((dimensao) => ({
    dimensao,
    nota: Number(new RegExp(`- ${dimensao}: (\\d+)`).exec(mensagem)?.[1] ?? -1),
  }));
  const forte = [...notas].filter((item) => item.nota >= 0 && item.dimensao !== prioridade).sort((a, b) => b.nota - a.nota)[0];
  const laboratorio = Number(/- (\d+): /.exec(mensagem.split('<exercicios_do_laboratorio>')[1] ?? '')?.[1] ?? NaN);
  return {
    leitura:
      '[Prévia local: texto de exemplo, sem IA.] Aqui aparece a leitura do diagnóstico feita pela IA de comunicação: o que a combinação das suas notas e respostas sugere sobre o seu momento atual, em linguagem direta.\n\nNa plataforma publicada, este texto é gerado a partir das suas respostas e da base do Método PALCO aprovada pela Aliny.',
    pontosFortes: [
      {
        dimensao: forte?.dimensao ?? prioridade,
        comoAproveitar: '[Prévia local] Como aproveitar este ponto forte no plano de ação.',
      },
    ],
    prioridade: {
      dimensao: prioridade,
      porque: '[Prévia local] Por que esta dimensão vem primeiro, ligando as notas ao que você declarou.',
      ligacaoComOPalco: '[Prévia local] Como ela se liga ao palco e à meta que você informou.',
    },
    sugestaoDeAjuste: null,
    semanas: [1, 2, 3, 4].map((semana) => ({
      semana,
      habilidade: `[Prévia local] Habilidade da semana ${semana}`,
      exercicio: '[Prévia local] Exercício da semana, com o passo a passo.',
      exercicioDoLaboratorio: semana === 1 && Number.isInteger(laboratorio) ? laboratorio : null,
      aplicacaoReal: '[Prévia local] Onde aplicar na vida real.',
      evidencia: '[Prévia local] Como saber que avançou.',
    })),
    perguntasParaRefinar: [],
  };
}

function exemploDeDna(): DnaGerado {
  return {
    mensagemCentral: '[Prévia local] A mensagem central da pessoa aparece aqui, em uma frase.',
    itens: ITENS_DO_DNA.map((item) => ({
      item,
      texto: `[Prévia local] Texto de exemplo para ${item.toLowerCase()}, sem IA. Hipótese a validar.`,
      origem: 'hipotese' as const,
      base: '',
    })),
    pendencias: ['[Prévia local] O que falta validar aparece aqui.'],
  };
}

function exemploDePlano(pedido: PedidoAoProvedor): PlanoGerado {
  const mensagem = pedido.mensagem.map((bloco) => bloco.texto).join('\n');
  const sistema = pedido.sistema.map((bloco) => bloco.texto).join('\n');
  const territorios = [...mensagem.matchAll(/^- território: (.+)$/gm)].map((linha) => linha[1]!.trim()).slice(0, 3);
  const atividade = /^- (AT\d\d): /m.exec(sistema)?.[1] ?? null;
  const fontes = ['conhecimento', 'experiencia', 'visao', 'prova'] as const;
  const formatos = ['dica', 'historia', 'opiniao', 'conversa'] as const;
  return {
    associacaoCentral: '[Prévia local] A ideia que você quer que as pessoas associem a você aparece aqui, em uma frase.',
    territorios: territorios.map((territorio) => ({
      territorio,
      porque: '[Prévia local] Por que este território entra no plano, ligado ao seu mapa e ao seu DNA.',
    })),
    semanas: [1, 2, 3, 4].map((semana) => ({
      semana,
      foco: `[Prévia local] Foco da semana ${semana}`,
      acoes: [0, 1].map((posicao) => ({
        acao: `[Prévia local] Ação ${posicao + 1} da semana ${semana}, a partir de uma entrada do seu mapa.`,
        fonte: fontes[(semana + posicao - 1) % 4]!,
        formato: formatos[(semana + posicao - 1) % 4]!,
        atividade: semana === 1 && posicao === 0 ? atividade : null,
        entrega: '[Prévia local] O que registrar.',
      })),
    })),
    provasQueFaltam: ['[Prévia local] Uma evidência que ainda falta e como conseguir.'],
    cuidados: ['[Prévia local] Um cuidado específico para você.'],
  };
}

const provedorDaPrevia: ProvedorDeIA = {
  nome: 'previa',
  async gerar(pedido): Promise<RespostaDoProvedor> {
    const exemplo =
      pedido.esquema === InterpretacaoSchema
        ? exemploDeInterpretacao(pedido)
        : pedido.esquema === DnaGeradoSchema
          ? exemploDeDna()
          : pedido.esquema === PlanoGeradoSchema
            ? exemploDePlano(pedido)
            : null;
    if (!exemplo) throw new Error('prévia local: tarefa de IA sem exemplo');
    await new Promise((resolver) => setTimeout(resolver, 600));
    return {
      texto: JSON.stringify(exemplo),
      motivoDeParada: 'concluida',
      uso: { entrada: 0, saida: 0, cacheEscrita: 0, cacheLeitura: 0 },
      modelo: 'previa-local',
      idDaRequisicao: null,
      saidaEstruturada: true,
    };
  },
};
