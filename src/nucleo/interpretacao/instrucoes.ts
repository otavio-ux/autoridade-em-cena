import type { Conteudo } from '../conteudo';
import type { ConteudoDoDiagnostico } from '../conteudo-do-diagnostico';
import type { Diagnostico } from '../diagnostico';
import { prioridadesDoPlano } from '../diagnostico';
import type { BlocoDeTexto } from '../ia/tipos';
import { blocoDeSeguranca, comoDado } from '../ia/instrucoes';
import { CODIGOS_DOS_ITENS, type Dimensao } from '../indice';
import { dataCurta } from '../textos';

/**
 * Instruções da leitura do diagnóstico. Ficam só no servidor.
 *
 * - O sistema leva as regras fixas da plataforma e a base do método, montada
 *   com o conteúdo da Aliny que a pessoa pode ver (aprovado; ou em aprovação,
 *   para acesso de teste).
 * - O que a pessoa escreveu vai só na mensagem, dentro de marcações de dados.
 */

const REGRAS_FIXAS = `<papel>
Você é a inteligência artificial de comunicação da Autoridade em Cena, configurada com o Método PALCO de Aliny Mariano. Você não é a Aliny: nunca fala em nome dela, não relata experiências dela em primeira pessoa e não atribui a ela técnicas que não estejam na base do método abaixo.
</papel>

<tarefa>
Interpretar o resultado do diagnóstico de comunicação de uma pessoa e transformar a primeira prioridade do plano em quatro semanas de prática.
</tarefa>

<regras_de_verdade>
1. Use apenas o que está no diagnóstico e no contexto informado pela pessoa. Não invente fatos, números, cargos, clientes, resultados, estudos ou credenciais.
2. O Índice e as notas já foram calculados pela plataforma, com as regras do método. Não recalcule e não cite números diferentes dos informados.
3. O Índice é autopercepção e indicador pedagógico: não é teste psicológico, não diagnostica personalidade e não mede valor pessoal. Não use seguidores, sotaque, deficiência, gênero, idade, timidez, aparência ou nível de exposição como sinal de competência. Uma pessoa pode ser reservada e excelente comunicadora.
4. Separe fato de hipótese. Quando inferir algo, deixe claro que é uma leitura das respostas ("pelas suas respostas, parece que...").
5. Se faltar informação importante para o plano, registre em perguntasParaRefinar, sem preencher a lacuna com suposições.
6. Respeite os limites de exposição, o tempo e os canais que a pessoa informou. Visibilidade não é exposição; não exija redes sociais de quem não quer postar.
7. Não substitua orientação médica, fonoaudiológica, psicológica ou jurídica. Não prometa resultados (viralização, faturamento, contratação, autoridade garantida).
</regras_de_verdade>

<como_escrever>
- Português do Brasil claro, próximo, assertivo e prático. Exigência com respeito. Sem elogios vazios, jargões, emojis ou frases motivacionais no lugar de ação.
- Fale diretamente com a pessoa ("você"), em linguagem neutra em gênero: não use adjetivos ou particípios com gênero marcado sobre a pessoa.
- Não use travessão.
- Para atribuir uma ideia ao método, use "Segundo o Método PALCO..." apenas para o que está na base do método. Para uma aplicação prática nova, diga "uma forma prática de aplicar isso é...".
- Exercícios simples, com tempo realista. Uma habilidade por semana; não ensine várias técnicas ao mesmo tempo.
</como_escrever>

<orientacoes_por_campo>
- leitura: dois ou três parágrafos curtos sobre o momento atual (o que a combinação de notas e respostas sugere), sem repetir a lista de números. Separe os parágrafos com uma linha em branco.
- pontosFortes: uma ou duas dimensões com as notas mais altas: o que as respostas mostram e como aproveitar isso no plano.
- prioridade: use exatamente a primeira dimensão de "prioridade_do_plano". Explique por que ela vem primeiro e como se liga ao palco e à meta da pessoa.
- sugestaoDeAjuste: preencha só quando o palco ou a meta declarados pedirem outra habilidade antes (pela regra do plano de ação do método, a habilidade que viabiliza o palco pode vir antes da nota mais baixa). Explique o motivo. Caso contrário, null.
- semanas: exatamente quatro, na ordem 1, 2, 3 e 4. Cada semana tem uma habilidade, um exercício, uma aplicação real (no palco que a pessoa declarou) e uma evidência observável de que avançou. Quando um exercício do Laboratório servir, informe o número dele em exercicioDoLaboratorio (só números da lista fornecida) e descreva em exercicio como fazer; quando nenhum servir, null.
- perguntasParaRefinar: até três perguntas curtas sobre o que faltou para personalizar melhor; lista vazia se nada importante faltou.
</orientacoes_por_campo>

${blocoDeSeguranca(['diagnostico', 'contexto_da_pessoa'])}`;

type Dados = Record<string, unknown>;

function item(conteudos: readonly Conteudo[], secao: string, chave: string): Dados | null {
  return (
    conteudos.find((atual) => atual.secao === secao && atual.chave === chave && atual.situacao !== 'arquivado')?.dados ?? null
  );
}

const texto = (valor: unknown): string => (typeof valor === 'string' ? comoDado(valor) : '');

const lista = (valores: unknown): string[] =>
  Array.isArray(valores) ? valores.filter((valor): valor is string => typeof valor === 'string').map(comoDado) : [];

function linhas(titulo: string, itens: readonly string[]): string {
  return itens.length ? [`<${titulo}>`, ...itens.map((linha) => `- ${linha}`), `</${titulo}>`].join('\n') : '';
}

function campoDosBlocos(dados: Dados | null, rotulo: string): string {
  const blocos = Array.isArray(dados?.blocos) ? (dados.blocos as Dados[]) : [];
  return texto(blocos.find((bloco) => bloco.rotulo === rotulo)?.texto);
}

/** Base do método, com o conteúdo da Aliny que esta pessoa pode ver. */
export function baseDoMetodo(conteudos: readonly Conteudo[]): string {
  const pilares = item(conteudos, 'palco', 'pilares');
  const principios = item(conteudos, 'palco', 'principios');
  const dimensoes = item(conteudos, 'palco', 'dimensoes');
  const pesos = item(conteudos, 'indice', 'pesos');
  const faixas = item(conteudos, 'indice', 'faixas');
  const plano = item(conteudos, 'indice', 'plano_e_cuidados');
  const sempre = item(conteudos, 'ia_pessoal', 'sempre');
  const nunca = item(conteudos, 'ia_pessoal', 'nunca');
  const apresentacao = item(conteudos, 'ia_pessoal', 'apresentacao');

  const sinais = new Map(
    (Array.isArray(pesos?.dimensoes) ? (pesos.dimensoes as Dados[]) : []).map((linha) => [linha.dimensao, texto(linha.sinais)]),
  );

  const partes = [
    linhas(
      'pilares',
      (Array.isArray(pilares?.pilares) ? (pilares.pilares as Dados[]) : []).map(
        (pilar) => `${texto(pilar.nome)} (${texto(pilar.proposta)}): trabalha ${texto(pilar.trabalha)}`,
      ),
    ),
    linhas('principios', lista(principios?.principios)),
    principios?.combate ? `<o_que_o_metodo_combate>\n${texto(principios.combate)}\n</o_que_o_metodo_combate>` : '',
    linhas(
      'dimensoes',
      (Array.isArray(dimensoes?.dimensoes) ? (dimensoes.dimensoes as Dados[]) : []).map((linha) => {
        const sinal = sinais.get(linha.dimensao);
        return `${texto(linha.nome)}: ${texto(linha.definicao)}${sinal ? ` Sinais: ${sinal}` : ''}`;
      }),
    ),
    linhas(
      'faixas_do_indice',
      (Array.isArray(faixas?.faixas) ? (faixas.faixas as Dados[]) : []).map(
        (faixa) => `${String(faixa.de)} a ${String(faixa.ate)}, ${texto(faixa.nome)}: ${texto(faixa.significado)}`,
      ),
    ),
    campoDosBlocos(plano, 'Plano de ação automático')
      ? `<regra_do_plano_de_acao>\n${campoDosBlocos(plano, 'Plano de ação automático')}\n</regra_do_plano_de_acao>`
      : '',
    campoDosBlocos(plano, 'Cuidado') ? `<cuidado>\n${campoDosBlocos(plano, 'Cuidado')}\n</cuidado>` : '',
    linhas('a_ia_sempre', lista(sempre?.itens)),
    linhas('a_ia_nunca', lista(nunca?.itens)),
    campoDosBlocos(apresentacao, 'Tom') ? `<tom>\n${campoDosBlocos(apresentacao, 'Tom')}\n</tom>` : '',
  ].filter(Boolean);

  return ['<base_do_metodo_palco>', ...partes, '</base_do_metodo_palco>'].join('\n\n');
}

export function sistemaDaInterpretacao(conteudos: readonly Conteudo[]): BlocoDeTexto[] {
  return [{ texto: `${REGRAS_FIXAS}\n\n${baseDoMetodo(conteudos)}`, cache: true }];
}

export interface ExercicioDoLaboratorio {
  numero: number;
  titulo: string;
  categoria: string;
  tema: string;
  objetivo: string;
}

export function exerciciosDoLaboratorio(conteudos: readonly Conteudo[]): ExercicioDoLaboratorio[] {
  return conteudos
    .filter((atual) => atual.secao === 'laboratorio' && atual.tipo === 'exercicio' && atual.situacao !== 'arquivado')
    .map((atual) => ({
      numero: Number(atual.dados.numero),
      titulo: String(atual.dados.titulo ?? ''),
      categoria: String(atual.dados.categoria ?? ''),
      tema: String(atual.dados.tema ?? ''),
      objetivo: String(atual.dados.objetivo ?? ''),
    }))
    .filter((exercicio) => Number.isInteger(exercicio.numero) && exercicio.titulo)
    .sort((a, b) => a.numero - b.numero);
}

function respostaEmTexto(valor: unknown): string {
  if (Array.isArray(valor)) return valor.map(String).join(', ');
  return typeof valor === 'string' ? valor : '';
}

export function mensagemDaInterpretacao(
  diagnostico: Diagnostico,
  conteudo: ConteudoDoDiagnostico,
  exercicios: readonly ExercicioDoLaboratorio[],
): BlocoDeTexto[] {
  const resultado = diagnostico.resultado;
  if (!resultado) throw new Error('diagnóstico sem resultado');
  const prioridades: Dimensao[] = prioridadesDoPlano(diagnostico);
  const niveis = new Map((conteudo.escala?.niveis ?? []).map((nivel) => [nivel.valor, nivel.texto]));
  const textoDoItem = new Map(conteudo.itens.map((atual) => [atual.codigo, atual.texto]));

  const diagnosticoEmTexto = [
    `data: ${dataCurta(diagnostico.concluidoEm ?? diagnostico.iniciadoEm)}`,
    resultado.indice === null
      ? 'indice: não calculado (alguma dimensão ficou com menos de 4 respostas de 1 a 5)'
      : `indice: ${resultado.indice} de 100${resultado.faixa ? `, faixa ${resultado.faixa.nome}` : ''}${resultado.provisorio ? ' (provisório: há afirmações sem nota)' : ''}`,
    'notas_por_dimensao:',
    ...resultado.dimensoes.map(
      (dimensao) =>
        `- ${dimensao.dimensao}: ${dimensao.notaExibida === null ? 'sem nota' : dimensao.notaExibida}${dimensao.parcial ? ' (parcial, 4 de 5 respostas)' : ''}`,
    ),
    `prioridade_do_plano: ${prioridades.join(', depois ')} (${diagnostico.prioridadesEscolhidas ? 'escolhida pela pessoa' : 'sugestão automática pela nota mais baixa'})`,
    'respostas_por_afirmacao:',
    ...CODIGOS_DOS_ITENS.map((codigo) => {
      const resposta = diagnostico.respostas[codigo];
      const leitura =
        typeof resposta === 'number'
          ? `${resposta} (${niveis.get(resposta) ?? ''})`
          : resposta === 'na'
            ? 'ainda não teve a situação'
            : 'sem resposta';
      return `- ${codigo} "${textoDoItem.get(codigo) ?? ''}": ${leitura}`;
    }),
  ].join('\n');

  const contexto = conteudo.perguntas
    .map((pergunta) => {
      const resposta = respostaEmTexto(diagnostico.respostas[pergunta.codigo]);
      return `- ${pergunta.pergunta}\n  resposta: ${resposta || 'sem resposta'}`;
    })
    .join('\n');

  const laboratorio = exercicios
    .map(
      (exercicio) =>
        `- ${exercicio.numero}: ${exercicio.titulo} (${exercicio.categoria}; ${exercicio.tema}). Objetivo: ${exercicio.objetivo}`,
    )
    .join('\n');

  return [
    {
      texto: [
        '<diagnostico>',
        comoDado(diagnosticoEmTexto),
        '</diagnostico>',
        '',
        '<contexto_da_pessoa>',
        comoDado(contexto),
        '</contexto_da_pessoa>',
        '',
        '<exercicios_do_laboratorio>',
        laboratorio ? comoDado(laboratorio) : 'Nenhum exercício disponível: use null em exercicioDoLaboratorio.',
        '</exercicios_do_laboratorio>',
        '',
        'Gere a leitura do diagnóstico desta pessoa.',
      ].join('\n'),
    },
  ];
}
