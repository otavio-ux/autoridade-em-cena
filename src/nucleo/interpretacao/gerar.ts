import type { Conteudo } from '../conteudo';
import type { ConteudoDoDiagnostico } from '../conteudo-do-diagnostico';
import { prioridadesDoPlano, type Diagnostico } from '../diagnostico';
import { gerarEstruturado, type Conferencia, type ResultadoDeGeracao } from '../ia/gerar-estruturado';
import type { DependenciasDeIA } from '../ia/tipos';
import { InterpretacaoSchema, type Interpretacao } from './esquema';
import { exerciciosDoLaboratorio, mensagemDaInterpretacao, sistemaDaInterpretacao } from './instrucoes';

/** Conferências de conteúdo que a validação de formato não pega. */
export function conferirInterpretacao(
  dados: Interpretacao,
  contexto: { prioridade: string; comNota: readonly string[]; exercicios: ReadonlySet<number> },
): Conferencia {
  const erros: string[] = [];
  if (dados.prioridade.dimensao !== contexto.prioridade) {
    erros.push(`prioridade.dimensao deve ser ${contexto.prioridade}, a primeira prioridade do plano.`);
  }
  dados.semanas.forEach((semana, indice) => {
    if (semana.semana !== indice + 1) erros.push(`semanas.${indice}.semana deve ser ${indice + 1}.`);
    if (semana.exercicioDoLaboratorio !== null && !contexto.exercicios.has(semana.exercicioDoLaboratorio)) {
      erros.push(
        `semanas.${indice}.exercicioDoLaboratorio: ${semana.exercicioDoLaboratorio} não está na lista fornecida; use um número da lista ou null.`,
      );
    }
  });
  for (const forte of dados.pontosFortes) {
    if (!contexto.comNota.includes(forte.dimensao)) erros.push(`pontosFortes: ${forte.dimensao} não tem nota neste diagnóstico.`);
  }
  if (dados.sugestaoDeAjuste && dados.sugestaoDeAjuste.dimensao === dados.prioridade.dimensao) {
    erros.push('sugestaoDeAjuste.dimensao deve ser diferente da prioridade (ou use null).');
  }
  return { erros, avisos: [] };
}

/** Sem travessão nos textos gerados (regra de escrita da marca). */
function semTravessao(texto: string): string {
  return texto.replace(/\s*\u2014\s*/g, ', ');
}

function limpar(dados: Interpretacao): Interpretacao {
  return JSON.parse(JSON.stringify(dados), (_chave, valor: unknown) => (typeof valor === 'string' ? semTravessao(valor) : valor));
}

export async function gerarInterpretacao(
  deps: DependenciasDeIA,
  entrada: { diagnostico: Diagnostico; conteudo: ConteudoDoDiagnostico; metodo: readonly Conteudo[] },
): Promise<ResultadoDeGeracao<Interpretacao>> {
  const { diagnostico, conteudo, metodo } = entrada;
  const prioridades = prioridadesDoPlano(diagnostico);
  const [prioridade] = prioridades;
  if (!diagnostico.resultado || !prioridade) throw new Error('diagnóstico sem prioridade para interpretar');
  const exercicios = exerciciosDoLaboratorio(metodo);
  const contexto = {
    prioridade,
    comNota: diagnostico.resultado.dimensoes.filter((dimensao) => dimensao.nota !== null).map((dimensao) => dimensao.dimensao),
    exercicios: new Set(exercicios.map((exercicio) => exercicio.numero)),
  };

  const resultado = await gerarEstruturado(deps.provedor, {
    rotulo: 'interpretacao_do_diagnostico',
    modelo: deps.config.modelo,
    esforco: deps.config.esforcoDaInterpretacao,
    maxTokens: deps.config.maxTokensDaInterpretacao,
    sistema: sistemaDaInterpretacao(metodo),
    mensagem: mensagemDaInterpretacao(diagnostico, conteudo, exercicios),
    esquema: InterpretacaoSchema,
    verificar: (dados) => conferirInterpretacao(dados, contexto),
    maxReparos: deps.config.maxReparos,
  });
  return { ...resultado, dados: limpar(resultado.dados) };
}
