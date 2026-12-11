import type { Conteudo } from '../conteudo';
import type { ConteudoDoDiagnostico } from '../conteudo-do-diagnostico';
import type { Diagnostico } from '../diagnostico';
import { gerarEstruturado, type Conferencia, type ResultadoDeGeracao } from '../ia/gerar-estruturado';
import { blocoDeSeguranca, comoDado } from '../ia/instrucoes';
import type { BlocoDeTexto, DependenciasDeIA } from '../ia/tipos';
import { baseDoMetodo } from '../interpretacao/instrucoes';
import type { ConteudoDoDna, RespostasDeIdentidade } from './conteudo';
import { DnaGeradoSchema, ITENS_DO_DNA, type DnaGerado, type DnaSalvo } from './esquema';

/**
 * Geração do DNA de Comunicação (Documento-Mestre, seção 4.1). Instruções
 * fixas e base do método no sistema; as respostas da pessoa só como dados.
 */

const REGRAS_FIXAS = `<papel>
Você é a inteligência artificial de comunicação da Autoridade em Cena, configurada com o Método PALCO de Aliny Mariano. Você não é a Aliny e nunca fala em nome dela.
</papel>

<tarefa>
Propor o DNA de Comunicação de uma pessoa: o manual da identidade de comunicação dela, com 17 itens, a partir das respostas do questionário de identidade e do contexto do diagnóstico. O DNA é um documento vivo, que a pessoa vai revisar, editar e aprovar. Não é um teste de personalidade.
</tarefa>

<regras_de_verdade>
1. A única fonte de informação sobre a pessoa são as respostas dela. Não invente credenciais, títulos, cargos, clientes, números, resultados, histórias, prêmios ou traços.
2. Classifique cada item em "origem":
   - informado: a pessoa disse isso; em "base", indique em que resposta.
   - interpretado: você organizou ou resumiu o que ela disse, sem acrescentar fatos; em "base", indique as respostas usadas.
   - hipotese: uma sugestão sua que as respostas não sustentam diretamente; escreva "hipótese a validar" no próprio texto.
3. Distinga sempre o que a pessoa é, o que deseja desenvolver e como pretende ser percebida. Não transforme aspiração em fato.
4. Diferencial sem prova é "hipótese a validar". Nunca escreva que a pessoa é "referência no mercado" ou equivalente sem que ela tenha dito e provado.
5. Identifique padrões de linguagem sem diagnosticar personalidade. Não use sotaque, deficiência, gênero, idade ou aparência como defeito ou como competência.
6. Respeite os limites de exposição que a pessoa declarou: não recomende expor o que ela quer manter fora.
7. Quando faltar informação, não preencha com frases genéricas: escreva o item com o que existe e registre o que falta em "pendencias". Com respostas muito curtas (por exemplo, só a profissão), a maioria dos itens será hipótese a validar, e as pendências dizem o que perguntar.
8. Referências de comunicação: extraia a técnica observável (abertura, síntese, pausa, narrativa), nunca a identidade, a voz ou os bordões de alguém.
</regras_de_verdade>

<como_escrever>
- Português do Brasil claro e específico: se uma frase puder ser copiada para o DNA de outra pessoa sem mudança, reescreva até servir só para esta.
- Aproveite as palavras da própria pessoa quando revelam como ela fala.
- Linguagem neutra em gênero ao falar da pessoa. Não use travessão.
- Posicionamento em uma frase: público + problema + abordagem + transformação.
- Atributos de identidade: de 3 a 5. Atributos de autoridade: de 2 a 4. Territórios de comunicação: de 3 a 4.
- Itens na ordem exata: ${ITENS_DO_DNA.join('; ')}.
</como_escrever>

${blocoDeSeguranca(['respostas_de_identidade', 'contexto_do_diagnostico'])}`;

function regrasDoMetodo(conteudo: ConteudoDoDna): string {
  const partes: string[] = [];
  if (conteudo.passos.length) {
    partes.push(
      [
        '<passos_da_geracao_do_dna>',
        ...conteudo.passos.map((passo, indice) => `${indice + 1}. ${comoDado(passo)}`),
        '</passos_da_geracao_do_dna>',
      ].join('\n'),
    );
  }
  if (conteudo.regra) partes.push(`<regra_do_dna>\n${comoDado(conteudo.regra)}\n</regra_do_dna>`);
  if (conteudo.exemplos.length) {
    partes.push(
      [
        '<exemplos_ficticios>',
        'Perfis inventados para mostrar o nível de qualidade esperado. Não são clientes reais. Não copie frases deles: o DNA desta pessoa vem só das respostas dela.',
        ...conteudo.exemplos.map((exemplo) =>
          [
            `## ${comoDado(exemplo.titulo)}`,
            `Premissa: ${comoDado(exemplo.premissa)}`,
            ...exemplo.itens.map((item) => `- ${comoDado(item.item)}: ${comoDado(item.texto)}`),
          ].join('\n'),
        ),
        '</exemplos_ficticios>',
      ].join('\n\n'),
    );
  }
  return partes.join('\n\n');
}

export function sistemaDoDna(conteudo: ConteudoDoDna, metodo: readonly Conteudo[]): BlocoDeTexto[] {
  return [{ texto: [REGRAS_FIXAS, baseDoMetodo(metodo), regrasDoMetodo(conteudo)].filter(Boolean).join('\n\n'), cache: true }];
}

export function mensagemDoDna(
  conteudo: ConteudoDoDna,
  respostas: RespostasDeIdentidade,
  diagnostico: { diagnostico: Diagnostico; conteudo: ConteudoDoDiagnostico } | null,
): BlocoDeTexto[] {
  const identidade = conteudo.perguntas
    .map((pergunta) => {
      const resposta = respostas[pergunta.codigo];
      const texto = resposta === undefined ? 'sem resposta' : 'texto' in resposta ? resposta.texto : 'não sabe ainda';
      return `- ${pergunta.codigo} ${pergunta.tema}: ${pergunta.pergunta}\n  resposta: ${texto}`;
    })
    .join('\n');

  const contexto = diagnostico
    ? diagnostico.conteudo.perguntas
        .map((pergunta) => {
          const valor = diagnostico.diagnostico.respostas[pergunta.codigo];
          const texto = Array.isArray(valor) ? valor.join(', ') : typeof valor === 'string' ? valor : '';
          return texto ? `- ${pergunta.pergunta}\n  resposta: ${texto}` : '';
        })
        .filter(Boolean)
        .join('\n')
    : '';

  return [
    {
      texto: [
        '<respostas_de_identidade>',
        comoDado(identidade),
        '</respostas_de_identidade>',
        '',
        '<contexto_do_diagnostico>',
        contexto ? comoDado(contexto) : 'A pessoa ainda não respondeu o diagnóstico.',
        '</contexto_do_diagnostico>',
        '',
        'Proponha o DNA de Comunicação desta pessoa.',
      ].join('\n'),
    },
  ];
}

/** Autoelogios que só valem com prova dita pela própria pessoa (regra do DNA, vale também para o plano de autoridade). */
export const AUTOELOGIOS_SEM_PROVA = [
  { padrao: /refer[eê]ncia no mercado/i, frase: 'referência no mercado' },
  { padrao: /refer[eê]ncia nacional/i, frase: 'referência nacional' },
  { padrao: /maior especialista/i, frase: 'maior especialista' },
];

export function conferirDna(dados: DnaGerado, textoDaPessoa: string): Conferencia {
  const erros: string[] = [];
  dados.itens.forEach((item, indice) => {
    const esperado = ITENS_DO_DNA[indice];
    if (item.item !== esperado) erros.push(`itens.${indice}.item deve ser "${esperado}" (ordem fixa dos 17 itens).`);
    if (item.origem !== 'hipotese' && !item.base.trim())
      erros.push(`itens.${indice}.base: diga em que resposta o item se apoia (ou use origem hipotese).`);
    for (const { padrao, frase } of AUTOELOGIOS_SEM_PROVA) {
      if (padrao.test(item.texto) && !padrao.test(textoDaPessoa)) {
        erros.push(`itens.${indice}.texto: a pessoa não disse nem provou "${frase}". Use "hipótese a validar" ou retire.`);
      }
    }
  });
  return { erros, avisos: [] };
}

export function semTravessao(texto: string): string {
  return texto.replace(/\s*\u2014\s*/g, ', ');
}

export function paraDnaSalvo(dados: DnaGerado): DnaSalvo {
  return {
    versaoDoEsquema: 1,
    mensagemCentral: semTravessao(dados.mensagemCentral),
    itens: dados.itens.map((item) => ({ ...item, texto: semTravessao(item.texto), base: semTravessao(item.base) })),
    pendencias: dados.pendencias.map(semTravessao),
  };
}

export async function gerarDna(
  deps: DependenciasDeIA,
  entrada: {
    conteudo: ConteudoDoDna;
    metodo: readonly Conteudo[];
    respostas: RespostasDeIdentidade;
    diagnostico: { diagnostico: Diagnostico; conteudo: ConteudoDoDiagnostico } | null;
  },
): Promise<ResultadoDeGeracao<DnaSalvo>> {
  const mensagem = mensagemDoDna(entrada.conteudo, entrada.respostas, entrada.diagnostico);
  const textoDaPessoa = mensagem.map((bloco) => bloco.texto).join('\n');
  const resultado = await gerarEstruturado(deps.provedor, {
    rotulo: 'dna',
    modelo: deps.config.modelo,
    esforco: deps.config.esforcoDoDna,
    maxTokens: deps.config.maxTokensDoDna,
    sistema: sistemaDoDna(entrada.conteudo, entrada.metodo),
    mensagem,
    esquema: DnaGeradoSchema,
    verificar: (dados) => conferirDna(dados, textoDaPessoa),
    maxReparos: deps.config.maxReparos,
  });
  return { ...resultado, dados: paraDnaSalvo(resultado.dados) };
}
