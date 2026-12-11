import type { Conteudo } from '../conteudo';
import type { ConteudoDoDiagnostico } from '../conteudo-do-diagnostico';
import { prioridadesDoPlano, type Diagnostico } from '../diagnostico';
import { AUTOELOGIOS_SEM_PROVA, semTravessao } from '../dna/gerar';
import type { DnaSalvo } from '../dna/esquema';
import { gerarEstruturado, type Conferencia, type ResultadoDeGeracao } from '../ia/gerar-estruturado';
import { blocoDeSeguranca, comoDado } from '../ia/instrucoes';
import type { BlocoDeTexto, DependenciasDeIA } from '../ia/tipos';
import { baseDoMetodo } from '../interpretacao/instrucoes';
import { FONTES, NOMES_DAS_FONTES, type ConteudoDaAutoridade, type MapaDeAutoridade } from './conteudo';
import { PlanoGeradoSchema, type PlanoGerado, type PlanoSalvo } from './esquema';

/**
 * Plano inicial de autoridade (Documento-Mestre, seção 7). Regras fixas e
 * base do método no sistema; o que a pessoa escreveu vai só como dado. O
 * banco de narrativas não vai para a IA: nas boas-vindas, a pessoa foi
 * avisada de que só o diagnóstico, o DNA e o plano de autoridade passam por IA.
 */

const REGRAS_FIXAS = `<papel>
Você é a inteligência artificial de comunicação da Autoridade em Cena, configurada com o Método PALCO de Aliny Mariano. Você não é a Aliny e nunca fala em nome dela.
</papel>

<tarefa>
Montar o plano inicial de autoridade de uma pessoa para as próximas quatro semanas, a partir do mapa de autoridade que ela preencheu (Conhecimento, Experiência, Visão e Prova, mais os territórios), do DNA de Comunicação e do diagnóstico. O plano transforma o que já existe em ações pequenas e repetidas, para que as pessoas associem os territórios a ela.
</tarefa>

<regras_de_verdade>
1. A única fonte de informação sobre a pessoa é o que ela informou. Não invente credenciais, cargos, clientes, números, resultados, histórias, depoimentos ou prêmios.
2. Cada ação parte de uma entrada real do mapa: diga em "acao" qual conhecimento, experiência, visão ou prova ela usa, com as palavras da pessoa.
3. Prova: só proponha mostrar publicamente o que a pessoa marcou como demonstrável. O que ainda não pode ser demonstrado, ou depende de autorização de outras pessoas, vai para "provasQueFaltam", com o passo para obter a evidência ou a autorização.
4. Autoridade não se autoproclama: nunca sugira que a pessoa se apresente como "referência", "maior especialista" ou equivalente.
5. Visibilidade não é exposição. Respeite os limites e os canais que a pessoa informou; não exija redes sociais de quem não quer postar. Ações em reuniões, aulas, conversas com clientes e eventos valem.
6. Não prometa resultados (seguidores, viralização, faturamento, contratação, autoridade garantida).
</regras_de_verdade>

<como_montar>
- associacaoCentral: a ideia que liga os territórios, em uma frase, com as palavras da pessoa.
- territorios: de 3 a 4 territórios da lista da pessoa, copiados exatamente como ela escreveu; em "porque", a ligação com o mapa e o DNA. Se a lista tiver só 3, use os 3.
- semanas: exatamente quatro, na ordem 1, 2, 3 e 4. Cada uma com um foco e de 2 a 3 ações pequenas e realistas, de 10 a 30 minutos cada. Repita a associação central em formatos diferentes ao longo das semanas (história, opinião, prova, dica e conversa) e use as quatro fontes no conjunto do plano.
- atividade: quando uma atividade prática da lista servir para a ação, informe o código (por exemplo AT03); senão, null. Prefira atividades que a pessoa ainda não fez e não repita a mesma em todas as semanas.
- entrega: o que a pessoa registra para saber que fez (a mensagem escrita, a evidência, a ação realizada).
- provasQueFaltam: até cinco evidências ou autorizações que fortaleceriam a autoridade e ainda não existem; lista vazia se nada faltar.
- cuidados: de 1 a 4 cuidados específicos desta pessoa (por exemplo, um limite de exposição que ela declarou).
- Português do Brasil claro, próximo e prático, falando com a pessoa ("você"), em linguagem neutra em gênero. Não use travessão.
</como_montar>

${blocoDeSeguranca(['mapa_de_autoridade', 'dna_de_comunicacao', 'diagnostico', 'atividades_feitas'])}`;

function metodoDaAutoridade(conteudo: ConteudoDaAutoridade): string {
  const partes: string[] = [];
  if (conteudo.orientacao)
    partes.push(`<orientacao_da_autoridade>\n${comoDado(conteudo.orientacao)}\n</orientacao_da_autoridade>`);
  for (const ficha of conteudo.fichas) {
    partes.push(
      [
        `<ficha titulo="${comoDado(ficha.titulo).replace(/"/g, "'")}">`,
        `Técnica: ${comoDado(ficha.tecnica)}`,
        `Por quê: ${comoDado(ficha.porQue)}`,
        `Adaptação: ${comoDado(ficha.adaptacao)}`,
        `Evitar: ${comoDado(ficha.evitar)}`,
        `Exemplo: ${comoDado(ficha.exemplo)}`,
        '</ficha>',
      ].join('\n'),
    );
  }
  if (conteudo.atividades.length) {
    partes.push(
      [
        '<atividades_praticas>',
        ...conteudo.atividades.map(
          (atividade) =>
            `- ${atividade.codigo}: ${comoDado(atividade.titulo)}${atividade.extra ? ' (atividade extra)' : ''}. ${comoDado(atividade.objetivoEPasso)} Tempo: ${comoDado(atividade.tempo)}.`,
        ),
        '</atividades_praticas>',
      ].join('\n'),
    );
  } else {
    partes.push('<atividades_praticas>\nNenhuma atividade disponível: use null em atividade.\n</atividades_praticas>');
  }
  return partes.join('\n\n');
}

export function sistemaDoPlano(conteudo: ConteudoDaAutoridade, metodo: readonly Conteudo[]): BlocoDeTexto[] {
  return [{ texto: [REGRAS_FIXAS, baseDoMetodo(metodo), metodoDaAutoridade(conteudo)].join('\n\n'), cache: true }];
}

/** Itens do DNA que orientam o plano. */
const ITENS_DO_DNA_PARA_O_PLANO = new Set([
  'Posicionamento',
  'Diferenciais',
  'Atributos de autoridade',
  'Territórios de comunicação',
  'Temas centrais',
  'Público prioritário',
  'Percepção desejada',
  'Diretrizes de autenticidade',
  'Recomendações de formatos de conteúdo',
]);

export interface EntradaDoPlano {
  conteudo: ConteudoDaAutoridade;
  metodo: readonly Conteudo[];
  mapa: Pick<MapaDeAutoridade, 'fontes' | 'territorios' | 'atividades'>;
  dna: { conteudo: DnaSalvo; aprovado: boolean } | null;
  diagnostico: { diagnostico: Diagnostico; conteudo: ConteudoDoDiagnostico } | null;
}

function respostaEmTexto(valor: unknown): string {
  if (Array.isArray(valor)) return valor.map(String).join(', ');
  return typeof valor === 'string' ? valor : '';
}

export function mensagemDoPlano(entrada: EntradaDoPlano): BlocoDeTexto[] {
  const { mapa, dna, diagnostico } = entrada;
  const mapaEmTexto = [
    ...FONTES.flatMap((fonte) =>
      mapa.fontes[fonte].map(
        (item) =>
          `- [${NOMES_DAS_FONTES[fonte]}] ${item.texto} (demonstrável: ${item.demonstravel ? 'sim' : 'não'}${item.fonteEPublico ? `; fonte e público: ${item.fonteEPublico}` : ''})`,
      ),
    ),
    'territorios:',
    ...mapa.territorios.map((territorio) => `- território: ${territorio}`),
  ].join('\n');

  const dnaEmTexto = dna
    ? [
        `situação: ${dna.aprovado ? 'aprovado pela pessoa' : 'rascunho, ainda não aprovado'}`,
        `mensagem central: ${dna.conteudo.mensagemCentral}`,
        ...dna.conteudo.itens
          .filter((item) => ITENS_DO_DNA_PARA_O_PLANO.has(item.item))
          .map(
            (item) =>
              `- ${item.item}: ${item.texto.replace(/\n+/g, ' ')}${item.origem === 'hipotese' ? ' (hipótese a validar)' : ''}`,
          ),
      ].join('\n')
    : '';

  let diagnosticoEmTexto = '';
  if (diagnostico?.diagnostico.resultado) {
    const { resultado } = diagnostico.diagnostico;
    diagnosticoEmTexto = [
      resultado.indice === null
        ? 'indice: não calculado'
        : `indice: ${resultado.indice} de 100${resultado.faixa ? `, faixa ${resultado.faixa.nome}` : ''}`,
      ...resultado.dimensoes.map((dimensao) => `- ${dimensao.dimensao}: ${dimensao.notaExibida ?? 'sem nota'}`),
      `prioridade_do_plano: ${prioridadesDoPlano(diagnostico.diagnostico).join(', depois ') || 'não definida'}`,
      'contexto:',
      ...diagnostico.conteudo.perguntas.map((pergunta) => {
        const resposta = respostaEmTexto(diagnostico.diagnostico.respostas[pergunta.codigo]);
        return `- ${pergunta.pergunta}\n  resposta: ${resposta || 'sem resposta'}`;
      }),
    ].join('\n');
  }

  const feitas = Object.entries(mapa.atividades)
    .filter(([, registro]) => registro.feita)
    .map(([codigo]) => codigo)
    .sort();

  return [
    {
      texto: [
        '<mapa_de_autoridade>',
        comoDado(mapaEmTexto),
        '</mapa_de_autoridade>',
        '',
        '<dna_de_comunicacao>',
        dnaEmTexto ? comoDado(dnaEmTexto) : 'A pessoa ainda não gerou o DNA de Comunicação.',
        '</dna_de_comunicacao>',
        '',
        '<diagnostico>',
        diagnosticoEmTexto ? comoDado(diagnosticoEmTexto) : 'A pessoa ainda não concluiu o diagnóstico.',
        '</diagnostico>',
        '',
        '<atividades_feitas>',
        feitas.length ? feitas.join(', ') : 'Nenhuma ainda.',
        '</atividades_feitas>',
        '',
        'Monte o plano inicial de autoridade desta pessoa.',
      ].join('\n'),
    },
  ];
}

function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim().toLowerCase();
}

export function conferirPlano(
  dados: PlanoGerado,
  contexto: {
    territorios: readonly string[];
    atividades: readonly string[];
    textoDaPessoa: string;
    temProvaDemonstravel: boolean;
  },
): Conferencia {
  const erros: string[] = [];
  const avisos: string[] = [];
  const permitidos = new Map(contexto.territorios.map((territorio) => [normalizar(territorio), territorio]));
  const usados = new Set<string>();
  dados.territorios.forEach((item, indice) => {
    const chave = normalizar(item.territorio);
    if (!permitidos.has(chave)) {
      erros.push(
        `territorios.${indice}.territorio deve ser um dos territórios da pessoa, copiado como ela escreveu: ${contexto.territorios.map((territorio) => `"${territorio}"`).join(', ')}.`,
      );
    } else if (usados.has(chave)) {
      erros.push(`territorios.${indice}.territorio está repetido.`);
    }
    usados.add(chave);
  });
  const minimo = Math.min(3, contexto.territorios.length);
  if (dados.territorios.length < minimo) erros.push(`territorios: escolha pelo menos ${minimo} territórios da lista da pessoa.`);

  dados.semanas.forEach((semana, indice) => {
    if (semana.semana !== indice + 1)
      erros.push(`semanas.${indice}.semana deve ser ${indice + 1} (semanas na ordem 1, 2, 3 e 4).`);
    semana.acoes.forEach((acao, posicao) => {
      if (acao.atividade !== null && !contexto.atividades.includes(acao.atividade)) {
        erros.push(
          `semanas.${indice}.acoes.${posicao}.atividade: use um código da lista de atividades (${contexto.atividades.join(', ') || 'nenhuma disponível'}) ou null.`,
        );
      }
      if (acao.formato === 'prova' && !contexto.temProvaDemonstravel) {
        avisos.push(`semanas.${indice}.acoes.${posicao}: ação de prova sem prova marcada como demonstrável.`);
      }
    });
  });

  const textos = [
    dados.associacaoCentral,
    ...dados.territorios.map((item) => item.porque),
    ...dados.semanas.flatMap((semana) => [semana.foco, ...semana.acoes.map((acao) => acao.acao)]),
  ];
  for (const { padrao, frase } of AUTOELOGIOS_SEM_PROVA) {
    if (textos.some((texto) => padrao.test(texto)) && !padrao.test(contexto.textoDaPessoa)) {
      erros.push(`A pessoa não disse nem provou "${frase}": retire a expressão do plano.`);
    }
  }
  return { erros, avisos };
}

export function paraPlanoSalvo(dados: PlanoGerado, modelo: string | null, territorios: readonly string[]): PlanoSalvo {
  const comoAPessoaEscreveu = new Map(territorios.map((territorio) => [normalizar(territorio), territorio]));
  return {
    versaoDoEsquema: 1,
    modelo,
    associacaoCentral: semTravessao(dados.associacaoCentral),
    territorios: dados.territorios.map((item) => ({
      territorio: comoAPessoaEscreveu.get(normalizar(item.territorio)) ?? item.territorio,
      porque: semTravessao(item.porque),
    })),
    semanas: dados.semanas.map((semana) => ({
      semana: semana.semana,
      foco: semTravessao(semana.foco),
      acoes: semana.acoes.map((acao) => ({
        acao: semTravessao(acao.acao),
        fonte: acao.fonte,
        formato: acao.formato,
        atividade: acao.atividade,
        entrega: semTravessao(acao.entrega),
        feita: false,
      })),
    })),
    provasQueFaltam: dados.provasQueFaltam.map(semTravessao),
    cuidados: dados.cuidados.map(semTravessao),
  };
}

export async function gerarPlano(deps: DependenciasDeIA, entrada: EntradaDoPlano): Promise<ResultadoDeGeracao<PlanoSalvo>> {
  const mensagem = mensagemDoPlano(entrada);
  const textoDaPessoa = mensagem.map((bloco) => bloco.texto).join('\n');
  const atividades = entrada.conteudo.atividades.map((atividade) => atividade.codigo);
  const resultado = await gerarEstruturado(deps.provedor, {
    rotulo: 'plano_de_autoridade',
    modelo: deps.config.modelo,
    esforco: deps.config.esforcoDoPlano,
    maxTokens: deps.config.maxTokensDoPlano,
    sistema: sistemaDoPlano(entrada.conteudo, entrada.metodo),
    mensagem,
    esquema: PlanoGeradoSchema,
    verificar: (dados) =>
      conferirPlano(dados, {
        territorios: entrada.mapa.territorios,
        atividades,
        textoDaPessoa,
        temProvaDemonstravel: entrada.mapa.fontes.prova.some((item) => item.demonstravel),
      }),
    maxReparos: deps.config.maxReparos,
  });
  return { ...resultado, dados: paraPlanoSalvo(resultado.dados, resultado.modelo, entrada.mapa.territorios) };
}
