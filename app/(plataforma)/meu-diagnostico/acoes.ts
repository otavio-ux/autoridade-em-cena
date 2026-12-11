'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { EstadoDoFormulario } from '@/src/interface/Formulario';
import { montarResultado, prioridadesDoPlano } from '@/src/nucleo/diagnostico';
import { calcularCustoUsd, ErroDeGeracao, mensagemParaOCliente, USO_ZERADO, type UsoDeTokens } from '@/src/nucleo/ia';
import { DIMENSOES, ehRespostaDoItem, limparRespostaDeContexto, type Dimensao } from '@/src/nucleo/indice';
import { gerarInterpretacao } from '@/src/nucleo/interpretacao';
import { lerDiagnosticos } from '@/src/servidor/diagnostico';
import { FalhaNoBanco, fonteDaSessao, fonteDoServidor } from '@/src/servidor/fontes';
import { dependenciasDeIA } from '@/src/servidor/ia/provedor';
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

const RECUSAS_DA_RESERVA: Partial<Record<string, ErroDeGeracao['codigo']>> = {
  em_andamento: 'em_andamento',
  limite_atingido: 'limite_atingido',
  orcamento_esgotado: 'orcamento_esgotado',
};

/**
 * Leitura do diagnóstico pela IA. Só roda quando a pessoa pede (nunca ao
 * abrir a página), dentro do limite de gerações da etapa e do orçamento do
 * mês. Falhas não contam no limite e ficam registradas com o custo.
 */
export async function gerarInterpretacaoAcao(_anterior: EstadoDoFormulario, dados: FormData): Promise<EstadoDoFormulario> {
  const contexto = await exigirPessoa();
  const id = String(dados.get('id') ?? '');
  const { conteudo, concluidos } = await lerDiagnosticos();
  const diagnostico = concluidos.find((item) => item.id === id);
  if (!diagnostico?.resultado || prioridadesDoPlano(diagnostico).length === 0) {
    return { situacao: 'erro', mensagem: 'Este diagnóstico ainda não tem um resultado para interpretar.' };
  }

  const servidor = await fonteDoServidor();
  let reserva: string;
  try {
    reserva = await servidor.reservarGeracao(contexto.pessoa.id, 'interpretacao_do_diagnostico', 1);
  } catch (erro) {
    const codigo = erro instanceof FalhaNoBanco && erro.recusa ? RECUSAS_DA_RESERVA[erro.recusa] : undefined;
    if (!codigo) registrar('reservar a geração', erro);
    return { situacao: 'erro', mensagem: mensagemParaOCliente(new ErroDeGeracao(codigo ?? 'falha_do_provedor')) };
  }

  const deps = dependenciasDeIA();
  let uso: UsoDeTokens = { ...USO_ZERADO };
  let custo: number | null = null;
  let chamadas = 0;
  let modelo: string | null = deps.config.modelo;
  try {
    const metodo = await (await fonteDaSessao()).conteudo.itens({ secoes: ['palco', 'indice', 'ia_pessoal', 'laboratorio'] });
    const resultado = await gerarInterpretacao(deps, { diagnostico, conteudo, metodo });
    ({ uso, custoUsd: custo, chamadas, modelo } = resultado);
    await servidor.salvarInterpretacao(contexto.pessoa.id, diagnostico.id, {
      versao: 1,
      prioridades: prioridadesDoPlano(diagnostico),
      modelo: resultado.modelo,
      conteudo: resultado.dados,
    });
    await servidor.finalizarGeracao(reserva, { situacao: 'concluida', modelo, uso, custoUsd: custo, chamadas, erro: null });
    if (resultado.avisos.length) console.warn(`ia: avisos da leitura do diagnóstico (${resultado.avisos.join(' | ')})`);
  } catch (erro) {
    const falha =
      erro instanceof ErroDeGeracao
        ? erro
        : new ErroDeGeracao('falha_do_provedor', {
            detalhes: [erro instanceof Error ? erro.message : 'desconhecida'],
            uso,
            custoUsd: custo,
          });
    console.warn(`ia: falha na leitura do diagnóstico (${falha.codigo}: ${falha.detalhes.join(' | ').slice(0, 300)})`);
    await servidor
      .finalizarGeracao(reserva, {
        situacao: 'falhou',
        modelo,
        uso: falha.uso,
        custoUsd: falha.custoUsd ?? calcularCustoUsd(falha.uso, modelo ?? ''),
        chamadas,
        erro: falha.codigo,
      })
      .catch((outro: unknown) => registrar('registrar a falha da geração', outro));
    return { situacao: 'erro', mensagem: mensagemParaOCliente(falha) };
  }
  revalidatePath('/meu-diagnostico');
  return { situacao: 'ok', mensagem: 'Leitura pronta.' };
}
