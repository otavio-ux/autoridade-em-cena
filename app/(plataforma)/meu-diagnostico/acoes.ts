'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { EstadoDoFormulario } from '@/src/interface/Formulario';
import { montarResultado } from '@/src/nucleo/diagnostico';
import { DIMENSOES, ehRespostaDoItem, limparRespostaDeContexto, type Dimensao } from '@/src/nucleo/indice';
import { lerDiagnosticos } from '@/src/servidor/diagnostico';
import { FalhaNoBanco, fonteDaSessao } from '@/src/servidor/fontes';
import { exigirPessoa } from '@/src/servidor/sessao';

/**
 * Ações do diagnóstico. O resultado é calculado aqui, no servidor, com as
 * regras do Documento-Mestre; o banco confere de novo quem pode gravar.
 */

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FALHA = 'Não conseguimos salvar agora. Confira a conexão e tente de novo.';

function registrar(acao: string, erro: unknown) {
  console.warn(`diagnóstico: falha ao ${acao} (${erro instanceof Error ? erro.message : 'desconhecida'})`);
}

export async function comecarDiagnosticoAcao(_anterior: EstadoDoFormulario): Promise<EstadoDoFormulario> {
  await exigirPessoa();
  const { conteudo } = await lerDiagnosticos();
  if (!conteudo.disponivel) return { situacao: 'erro', mensagem: 'O diagnóstico ainda está em preparação.' };
  try {
    await (await fonteDaSessao()).diagnostico.iniciar(conteudo.assinaturas);
  } catch (erro) {
    registrar('começar', erro);
    return { situacao: 'erro', mensagem: FALHA };
  }
  revalidatePath('/', 'layout');
  redirect('/meu-diagnostico/responder/contexto');
}

export type ResultadoDoSalvamento = { ok: true } | { ok: false; mensagem: string };

/** Salva uma resposta (chamada a cada resposta, pela página do questionário). */
export async function salvarRespostaAcao(id: string, codigo: string, valor: unknown): Promise<ResultadoDoSalvamento> {
  await exigirPessoa();
  if (typeof id !== 'string' || !ID.test(id) || typeof codigo !== 'string') return { ok: false, mensagem: FALHA };
  let limpo: ReturnType<typeof limparRespostaDeContexto> | 1 | 2 | 3 | 4 | 5 | 'na' | null;
  if (/^[INPFA][1-5]$/.test(codigo)) {
    if (valor !== null && !ehRespostaDoItem(valor)) return { ok: false, mensagem: 'Resposta fora da escala.' };
    limpo = valor;
  } else if (/^D(0[1-9]|1[0-7])$/.test(codigo)) {
    limpo = valor === null ? null : limparRespostaDeContexto(valor);
  } else {
    return { ok: false, mensagem: 'Pergunta desconhecida.' };
  }
  try {
    await (await fonteDaSessao()).diagnostico.salvarResposta(id, codigo, limpo);
    return { ok: true };
  } catch (erro) {
    if (erro instanceof FalhaNoBanco && erro.recusa === 'nao_encontrado') {
      return { ok: false, mensagem: 'Este diagnóstico já foi concluído. Recarregue a página.' };
    }
    registrar('salvar uma resposta', erro);
    return { ok: false, mensagem: FALHA };
  }
}

export async function concluirDiagnosticoAcao(_anterior: EstadoDoFormulario, dados: FormData): Promise<EstadoDoFormulario> {
  await exigirPessoa();
  const id = String(dados.get('id') ?? '');
  const { conteudo, emAndamento } = await lerDiagnosticos();
  if (!emAndamento || emAndamento.id !== id) {
    return { situacao: 'erro', mensagem: 'Este diagnóstico já foi concluído. Recarregue a página.' };
  }
  if (!conteudo.disponivel) return { situacao: 'erro', mensagem: 'O diagnóstico está em preparação. Tente de novo mais tarde.' };
  try {
    await (await fonteDaSessao()).diagnostico.concluir(id, montarResultado(emAndamento.respostas, conteudo.faixas));
  } catch (erro) {
    registrar('concluir', erro);
    return { situacao: 'erro', mensagem: FALHA };
  }
  revalidatePath('/', 'layout');
  redirect('/meu-diagnostico');
}

export async function escolherPrioridadesAcao(_anterior: EstadoDoFormulario, dados: FormData): Promise<EstadoDoFormulario> {
  await exigirPessoa();
  const id = String(dados.get('id') ?? '');
  const automatico = dados.get('intencao') === 'automatico';
  const escolhidas = ['primeira', 'segunda']
    .map((campo) => String(dados.get(campo) ?? ''))
    .filter((valor): valor is Dimensao => (DIMENSOES as readonly string[]).includes(valor));
  if (!automatico && escolhidas.length === 0) return { situacao: 'erro', mensagem: 'Escolha a primeira prioridade.' };
  if (escolhidas.length === 2 && escolhidas[0] === escolhidas[1]) {
    return { situacao: 'erro', mensagem: 'Escolha duas dimensões diferentes, ou deixe a segunda em branco.' };
  }
  try {
    await (await fonteDaSessao()).diagnostico.escolherPrioridades(id, automatico ? null : escolhidas);
  } catch (erro) {
    registrar('ajustar o plano', erro);
    return { situacao: 'erro', mensagem: FALHA };
  }
  revalidatePath('/', 'layout');
  return { situacao: 'ok', mensagem: automatico ? 'O plano voltou à sugestão automática.' : 'Prioridade atualizada.' };
}
