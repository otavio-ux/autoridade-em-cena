import { FASE_PUBLICADA, PAGINAS_ADIANTADAS } from './marca';

/**
 * Menu da área do cliente, na ordem e com os nomes do briefing.
 * Os ícones vão por nome, para o menu poder ser montado no navegador.
 */

export type NomeDoIcone =
  | 'primeiros-passos'
  | 'visao-geral'
  | 'diagnostico'
  | 'dna'
  | 'narrativas'
  | 'autoridade'
  | 'evolucao'
  | 'radar'
  | 'roteiros'
  | 'teleprompter'
  | 'conteudos'
  | 'calendario'
  | 'laboratorio'
  | 'gravacao'
  | 'configurar-ia'
  | 'guia'
  | 'conta';

export interface PaginaDoMenu {
  titulo: string;
  caminho: `/${string}`;
  icone: NomeDoIcone;
  /** Fase de desenvolvimento em que a página passa a funcionar. */
  fase: number;
  /** Para que serve, na voz da plataforma. */
  descricao: string;
  /** O que a página vai ter, para as páginas ainda em construção. */
  recursos: readonly string[];
  /** Materiais da Aliny de que a página depende, quando houver. */
  dependeDaAliny?: string;
}

export interface GrupoDoMenu {
  titulo: string;
  paginas: readonly PaginaDoMenu[];
}

export const MENU: readonly GrupoDoMenu[] = [
  {
    titulo: 'COMECE AQUI',
    paginas: [
      {
        titulo: 'Primeiros passos',
        caminho: '/primeiros-passos',
        icone: 'primeiros-passos',
        fase: 1,
        descricao: 'Seis etapas para configurar sua comunicação, no seu ritmo.',
        recursos: [],
      },
      {
        titulo: 'Visão geral',
        caminho: '/visao-geral',
        icone: 'visao-geral',
        fase: 1,
        descricao: 'Seu desenvolvimento, sua configuração e o que você vai comunicar.',
        recursos: [],
      },
    ],
  },
  {
    titulo: 'MEU DESENVOLVIMENTO',
    paginas: [
      {
        titulo: 'Meu diagnóstico',
        caminho: '/meu-diagnostico',
        icone: 'diagnostico',
        fase: 2,
        descricao:
          'Um retrato da sua comunicação hoje. Você responde a um questionário com perguntas objetivas, escalas e campos abertos, e recebe seu Índice de Comunicação, de 0 a 100, com um plano de ação.',
        recursos: [
          'Questionário do diagnóstico, salvo a cada resposta',
          'Índice de Comunicação e gráfico das cinco dimensões: Identidade, Narrativa, Performance, Influência e Autoridade',
          'Pontos fortes, lacunas e a dimensão prioritária',
          'Três objetivos iniciais e um plano de ação',
          'Reavaliação pelo questionário, quando você quiser',
        ],
        dependeDaAliny: 'perguntas do diagnóstico e critérios do Índice de Comunicação',
      },
      {
        titulo: 'DNA de Comunicação',
        caminho: '/dna-de-comunicacao',
        icone: 'dna',
        fase: 2,
        descricao:
          'O manual da sua identidade de comunicação: essência, posicionamento, tom de voz, temas centrais e o que evitar. Ele orienta seus conteúdos e a sua IA pessoal.',
        recursos: [
          'Questionário de identidade',
          'Documento com 17 itens, todos editáveis',
          'Exportação em PDF e Markdown',
        ],
        dependeDaAliny: 'perguntas do questionário de identidade e exemplos de DNA de Comunicação',
      },
      {
        titulo: 'Minhas narrativas',
        caminho: '/minhas-narrativas',
        icone: 'narrativas',
        fase: 2,
        descricao:
          'Seu banco de histórias pessoais e profissionais. Experiências reais viram matéria-prima para conteúdos que despertam interesse.',
        recursos: [
          'Cadastro com contexto, conflito, aprendizado e mensagem de cada história',
          'Doze categorias, da sua origem às histórias do dia a dia',
          'Busca e perguntas orientadoras',
          'Exportação do banco para atualizar a sua IA',
        ],
        dependeDaAliny: 'perguntas orientadoras das narrativas',
      },
      {
        titulo: 'Minha autoridade',
        caminho: '/minha-autoridade',
        icone: 'autoridade',
        fase: 2,
        descricao:
          'O mapa do que sustenta a sua autoridade: conhecimentos, experiências, resultados e os temas que você quer que as pessoas associem a você.',
        recursos: [
          'Mapa de autoridade',
          'Atividades práticas de construção de autoridade',
          'Plano inicial de autoridade, salvo e editável',
          'Acompanhamento das ações realizadas',
        ],
        dependeDaAliny: 'atividades de construção de autoridade',
      },
      {
        titulo: 'Minha evolução',
        caminho: '/minha-evolucao',
        icone: 'evolucao',
        fase: 5,
        descricao:
          'O acompanhamento do seu desenvolvimento: do Índice de Comunicação inicial ao atual, com exercícios, narrativas, roteiros e conteúdos.',
        recursos: [
          'Indicadores de evolução',
          'Comparação de uma gravação inicial com uma posterior, no seu aparelho',
          'Ficha de autoavaliação com oito critérios',
          'Objetivos com prazos e ações',
        ],
      },
    ],
  },
  {
    titulo: 'ESTÚDIO DE CONTEÚDO',
    paginas: [
      {
        titulo: 'Radar de temas',
        caminho: '/radar-de-temas',
        icone: 'radar',
        fase: 4,
        descricao:
          'Possibilidades de conteúdo a partir dos territórios do seu DNA de Comunicação, com comandos prontos para usar na sua IA pessoal.',
        recursos: [
          'Nove categorias de temas, de autoridade a tendências',
          'Comandos para copiar',
          'Ideias salvas',
        ],
      },
      {
        titulo: 'Meus roteiros',
        caminho: '/meus-roteiros',
        icone: 'roteiros',
        fase: 4,
        descricao:
          'Editor e organizador de roteiros: abertura, desenvolvimento, fechamento, chamada para ação e orientações de performance.',
        recursos: [
          'Oito formatos, de Reels a entrevistas',
          'Status de cada roteiro, da ideia ao publicado',
          'Comandos para criar roteiros na sua IA',
          'Envio direto para o teleprompter',
        ],
      },
      {
        titulo: 'Teleprompter',
        caminho: '/teleprompter',
        icone: 'teleprompter',
        fase: 4,
        descricao: 'Um teleprompter no navegador, pensado primeiro para o celular.',
        recursos: [
          'Roteiros salvos ou texto colado',
          'Velocidade, tamanho da letra e espaçamento',
          'Contagem regressiva, pausa e reinício',
          'Tela cheia, modo espelhado e fundo claro ou escuro',
        ],
      },
      {
        titulo: 'Meus conteúdos',
        caminho: '/meus-conteudos',
        icone: 'conteudos',
        fase: 4,
        descricao:
          'Sua biblioteca de conteúdos publicados, com as métricas que você anotar, para descobrir o que funciona melhor.',
        recursos: [
          'Registro com canal, link e data de publicação',
          'Visualizações, curtidas, comentários, compartilhamentos e salvamentos',
          'Destaque dos conteúdos com melhores resultados',
        ],
      },
      {
        titulo: 'Calendário editorial',
        caminho: '/calendario-editorial',
        icone: 'calendario',
        fase: 4,
        descricao: 'O planejamento dos seus conteúdos, por semana e por mês.',
        recursos: [
          'Visões semanal e mensal',
          'Ligação com roteiros e formatos',
          'Status e reorganização das publicações',
        ],
      },
    ],
  },
  {
    titulo: 'TREINAMENTO E PERFORMANCE',
    paginas: [
      {
        titulo: 'Laboratório de comunicação',
        caminho: '/laboratorio-de-comunicacao',
        icone: 'laboratorio',
        fase: 5,
        descricao:
          'Exercícios curtos e práticos com técnicas da Aliny, em seis categorias: clareza, voz e presença, autoridade, câmera, narrativa e influência.',
        recursos: [
          'Explicação da técnica, exemplo e orientação prática',
          'Observações e autoavaliação',
          'Exercícios concluídos',
        ],
        dependeDaAliny: 'exercícios do Laboratório',
      },
      {
        titulo: 'Preparação de gravação',
        caminho: '/preparacao-de-gravacao',
        icone: 'gravacao',
        fase: 5,
        descricao: 'Os bastidores antes de gravar: checklist, direção de performance e o roteiro no teleprompter.',
        recursos: [
          'Checklist com dez perguntas antes de gravar',
          'Direção de performance do roteiro',
          'Gravação e reprodução no próprio aparelho',
        ],
      },
    ],
  },
  {
    titulo: 'MINHA IA DE COMUNICAÇÃO',
    paginas: [
      {
        titulo: 'Configurar minha IA',
        caminho: '/configurar-minha-ia',
        icone: 'configurar-ia',
        fase: 3,
        descricao:
          'O pacote para configurar a sua IA pessoal no ChatGPT ou no Claude, montado a partir do que você salvou aqui, sem nova geração a cada exportação.',
        recursos: [
          'Seis documentos: DNA, narrativas, autoridade, método, instruções e comandos',
          'Exportação individual e completa, em Markdown e PDF',
          'Atualização sempre que o seu DNA ou as suas histórias mudarem',
        ],
        dependeDaAliny: 'material da metodologia PALCO, técnicas e o texto que apresenta a IA',
      },
      {
        titulo: 'Guia de utilização',
        caminho: '/guia-de-utilizacao',
        icone: 'guia',
        fase: 3,
        descricao: 'O passo a passo para usar a sua IA de Comunicação no ChatGPT e no Claude, com comandos prontos.',
        recursos: [
          'Configuração passo a passo',
          'Biblioteca de comandos por finalidade, com botão para copiar',
          'Como atualizar a sua IA',
        ],
        dependeDaAliny: 'comandos de IA',
      },
    ],
  },
  {
    titulo: 'CONFIGURAÇÕES',
    paginas: [
      {
        titulo: 'Minha conta',
        caminho: '/minha-conta',
        icone: 'conta',
        fase: 1,
        descricao: 'Seus dados, seu acesso e a sua privacidade.',
        recursos: [],
      },
    ],
  },
];

export const PAGINAS: readonly PaginaDoMenu[] = MENU.flatMap((grupo) => grupo.paginas);

export function paginaDoMenu(caminho: string): PaginaDoMenu {
  const pagina = PAGINAS.find((item) => item.caminho === caminho);
  if (!pagina) throw new Error(`página fora do menu: ${caminho}`);
  return pagina;
}

export function estaPublicada(pagina: Pick<PaginaDoMenu, 'fase' | 'caminho'>, fase = FASE_PUBLICADA): boolean {
  return pagina.fase <= fase || PAGINAS_ADIANTADAS.has(pagina.caminho);
}

/** Item do menu aberto: a própria página ou uma página dentro dela. */
export function estaAberta(caminhoDoItem: string, caminhoAtual: string): boolean {
  return caminhoAtual === caminhoDoItem || caminhoAtual.startsWith(`${caminhoDoItem}/`);
}
