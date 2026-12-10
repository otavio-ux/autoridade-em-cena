import { FASE_PUBLICADA, PAGINAS_ADIANTADAS } from './marca';

/**
 * As seis etapas dos Primeiros passos, com o benefício de cada uma.
 * O progresso vem do banco (etapas_da_configuracao): cada funcionalidade
 * grava quando a etapa dela começa e termina.
 */

export interface Etapa {
  numero: 1 | 2 | 3 | 4 | 5 | 6;
  titulo: string;
  /** O que a pessoa faz na etapa. */
  acao: string;
  /** Por que vale a pena. */
  beneficio: string;
  caminho: `/${string}`;
  /** Fase de desenvolvimento em que a etapa passa a funcionar. */
  fase: number;
}

export const ETAPAS: readonly Etapa[] = [
  {
    numero: 1,
    titulo: 'Conheça seu momento atual',
    acao: 'Preencha o diagnóstico de comunicação.',
    beneficio:
      'Você descobre seu Índice de Comunicação e quais dimensões pedem mais atenção, para saber por onde começar.',
    caminho: '/meu-diagnostico',
    fase: 2,
  },
  {
    numero: 2,
    titulo: 'Descubra sua identidade',
    acao: 'Construa o seu DNA de Comunicação.',
    beneficio:
      'Você ganha o manual da sua comunicação, com tom de voz, temas, diferenciais e o que evitar. Ele orienta todos os seus conteúdos.',
    caminho: '/dna-de-comunicacao',
    fase: 2,
  },
  {
    numero: 3,
    titulo: 'Organize suas histórias',
    acao: 'Monte o seu banco de narrativas pessoais e profissionais.',
    beneficio:
      'Suas experiências viram matéria-prima de conteúdo, e você deixa de depender de inspiração para saber o que falar.',
    caminho: '/minhas-narrativas',
    fase: 2,
  },
  {
    numero: 4,
    titulo: 'Defina sua autoridade',
    acao: 'Mapeie seus conhecimentos e resultados e escolha os temas pelos quais quer ganhar reconhecimento.',
    beneficio: 'Você sabe quais temas reforçar e recebe um plano inicial para construir reconhecimento.',
    caminho: '/minha-autoridade',
    fase: 2,
  },
  {
    numero: 5,
    titulo: 'Prepare sua inteligência artificial',
    acao: 'Gere o material personalizado para configurar a sua IA.',
    beneficio:
      'A sua IA no ChatGPT ou no Claude passa a conhecer seu DNA, suas histórias e o método da Aliny, e responde de um jeito coerente com você.',
    caminho: '/configurar-minha-ia',
    fase: 3,
  },
  {
    numero: 6,
    titulo: 'Entre em cena',
    acao: 'Conheça o Estúdio de Conteúdo e o Laboratório de Comunicação.',
    beneficio: 'Você passa a aplicar tudo no dia a dia: temas, roteiros, teleprompter e treino.',
    caminho: '/primeiros-passos',
    fase: 5,
  },
];

export interface RegistroDeEtapa {
  etapa: number;
  iniciadaEm: string;
  concluidaEm: string | null;
}

export type SituacaoDaEtapa = 'concluida' | 'em-andamento' | 'nao-iniciada' | 'em-construcao';

export interface EtapaNaJornada extends Etapa {
  situacao: SituacaoDaEtapa;
  iniciadaEm: string | null;
  concluidaEm: string | null;
}

export interface Jornada {
  etapas: EtapaNaJornada[];
  concluidas: number;
  total: number;
  /** De 0 a 100, pelas etapas concluídas. */
  percentual: number;
  /** A etapa em andamento ou, se não houver, a primeira não concluída. Null quando tudo terminou. */
  proxima: EtapaNaJornada | null;
}

export function montarJornada(
  registros: readonly RegistroDeEtapa[],
  fase = FASE_PUBLICADA,
  adiantadas: ReadonlySet<string> = PAGINAS_ADIANTADAS,
): Jornada {
  const porNumero = new Map(registros.map((registro) => [registro.etapa, registro]));
  const etapas: EtapaNaJornada[] = ETAPAS.map((etapa) => {
    const registro = porNumero.get(etapa.numero);
    const publicada = etapa.fase <= fase || adiantadas.has(etapa.caminho);
    const situacao: SituacaoDaEtapa = registro?.concluidaEm
      ? 'concluida'
      : registro
        ? 'em-andamento'
        : publicada
          ? 'nao-iniciada'
          : 'em-construcao';
    return { ...etapa, situacao, iniciadaEm: registro?.iniciadaEm ?? null, concluidaEm: registro?.concluidaEm ?? null };
  });
  const concluidas = etapas.filter((etapa) => etapa.situacao === 'concluida').length;
  const proxima =
    etapas.find((etapa) => etapa.situacao === 'em-andamento') ??
    etapas.find((etapa) => etapa.situacao !== 'concluida') ??
    null;
  return {
    etapas,
    concluidas,
    total: etapas.length,
    percentual: Math.round((concluidas / etapas.length) * 100),
    proxima,
  };
}
