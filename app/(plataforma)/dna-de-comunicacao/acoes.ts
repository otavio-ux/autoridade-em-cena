'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { EstadoDoFormulario } from '@/src/interface/Formulario';
import { gerarDna, MINIMO_PARA_GERAR, respondidasComTexto, type DnaSalvo } from '@/src/nucleo/dna';
import { calcularCustoUsd, ErroDeGeracao, mensagemParaOCliente, USO_ZERADO, type UsoDeTokens } from '@/src/nucleo/ia';
import { lerDiagnosticos } from '@/src/servidor/diagnostico';
import { lerDna } from '@/src/servidor/dna';
import { FalhaNoBanco, fonteDaSessao, fonteDoServidor } from '@/src/servidor/fontes';
import { dependenciasDeIA } from '@/src/servidor/ia/provedor';
import { exigirPessoa } from '@/src/servidor/sessao';

/**
 * Ações do DNA de Comunicação. A IA só roda quando a pessoa pede, dentro do
 * limite de gerações da etapa 2; edições e aprovação são da própria pessoa.
 */

const FALHA = 'Não conseguimos salvar agora. Confira a conexão e tente de novo.';

function registrar(acao: string, erro: unknown) {
  console.warn(`dna: falha ao ${acao} (${erro instanceof Error ? erro.message : 'desconhecida'})`);
}

function mensagemDaFalha(erro: unknown, acao: string): string {
  if (erro instanceof FalhaNoBanco && erro.recusa === 'conflito_de_versao') {
    return 'O seu DNA mudou enquanto você editava (uma versão nova foi salva). Abra a versão atual e refaça a mudança.';
  }
  registrar(acao, erro);
  return FALHA;
}

export type ResultadoDoSalvamento = { ok: true } | { ok: false; mensagem: string };

export async function salvarRespostaDeIdentidadeAcao(codigo: string, valor: unknown): Promise<ResultadoDoSalvamento> {
  await exigirPessoa();
  if (typeof codigo !== 'string' || !/^ID(0[1-9]|1[0-8])$/.test(codigo)) return { ok: false, mensagem: 'Pergunta desconhecida.' };
  let limpo: { texto: string } | { naoSeiAinda: true } | null = null;
  if (valor && typeof valor === 'object' && 'naoSeiAinda' in valor && (valor as { naoSeiAinda: unknown }).naoSeiAinda === true) {
    limpo = { naoSeiAinda: true };
  } else if (valor && typeof valor === 'object' && 'texto' in valor && typeof (valor as { texto: unknown }).texto === 'string') {
    const texto = (valor as { texto: string }).texto.replace(/\r\n?/g, '\n').trim().slice(0, 4000);
    limpo = texto ? { texto } : null;
  }
  try {
    await (await fonteDaSessao()).dna.salvarResposta(codigo, limpo);
    return { ok: true };
  } catch (erro) {
    registrar('salvar uma resposta', erro);
    return { ok: false, mensagem: FALHA };
  }
}

const RECUSAS_DA_RESERVA: Partial<Record<string, ErroDeGeracao['codigo']>> = {
  em_andamento: 'em_andamento',
  limite_atingido: 'limite_atingido',
  orcamento_esgotado: 'orcamento_esgotado',
};

export async function gerarDnaAcao(_anterior: EstadoDoFormulario): Promise<EstadoDoFormulario> {
  const contexto = await exigirPessoa();
  const { conteudo, respostas } = await lerDna();
  if (!conteudo.disponivel) return { situacao: 'erro', mensagem: 'O questionário de identidade ainda está em preparação.' };
  if (respondidasComTexto(respostas) < MINIMO_PARA_GERAR) {
    return { situacao: 'erro', mensagem: `Responda pelo menos ${MINIMO_PARA_GERAR} perguntas do questionário para gerar o DNA.` };
  }

  const servidor = await fonteDoServidor();
  let reserva: string;
  try {
    reserva = await servidor.reservarGeracao(contexto.pessoa.id, 'dna', 2);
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
    const [metodo, diagnosticos] = await Promise.all([
      (await fonteDaSessao()).conteudo.itens({ secoes: ['palco', 'indice', 'ia_pessoal'] }),
      lerDiagnosticos(),
    ]);
    const ultimo = diagnosticos.concluidos[0] ?? diagnosticos.emAndamento;
    const resultado = await gerarDna(deps, {
      conteudo,
      metodo,
      respostas,
      diagnostico: ultimo ? { diagnostico: ultimo, conteudo: diagnosticos.conteudo } : null,
    });
    ({ uso, custoUsd: custo, chamadas, modelo } = resultado);
    await servidor.salvarDnaGerado(contexto.pessoa.id, resultado.dados, resultado.modelo);
    await servidor.finalizarGeracao(reserva, { situacao: 'concluida', modelo, uso, custoUsd: custo, chamadas, erro: null });
    if (resultado.avisos.length) console.warn(`ia: avisos do DNA (${resultado.avisos.join(' | ')})`);
  } catch (erro) {
    const falha =
      erro instanceof ErroDeGeracao
        ? erro
        : new ErroDeGeracao('falha_do_provedor', {
            detalhes: [erro instanceof Error ? erro.message : 'desconhecida'],
            uso,
            custoUsd: custo,
          });
    console.warn(`ia: falha no DNA (${falha.codigo}: ${falha.detalhes.join(' | ').slice(0, 300)})`);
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
  revalidatePath('/', 'layout');
  redirect('/dna-de-comunicacao?aviso=gerado');
}

function texto(dados: FormData, nome: string, limite: number): string {
  const valor = dados.get(nome);
  return typeof valor === 'string' ? valor.replace(/\r\n?/g, '\n').trim().slice(0, limite) : '';
}

export async function salvarDnaEditadoAcao(_anterior: EstadoDoFormulario, dados: FormData): Promise<EstadoDoFormulario> {
  await exigirPessoa();
  const versaoBase = Number(dados.get('versao'));
  const { atual } = await lerDna();
  if (!atual) return { situacao: 'erro', mensagem: 'Gere o DNA antes de editar.' };
  if (atual.versao !== versaoBase) {
    return { situacao: 'erro', mensagem: mensagemDaFalha(new FalhaNoBanco('versao', 'conflito_de_versao'), 'editar') };
  }
  const mensagemCentral = texto(dados, 'mensagemCentral', 300);
  if (!mensagemCentral) return { situacao: 'erro', mensagem: 'Escreva a mensagem central.' };
  const itens: DnaSalvo['itens'] = [];
  for (const [indice, item] of atual.conteudo.itens.entries()) {
    const novo = texto(dados, `item-${indice}`, 800);
    if (!novo) return { situacao: 'erro', mensagem: `O item "${item.item}" ficou vazio.` };
    itens.push(novo === item.texto ? item : { ...item, texto: novo, origem: 'editado' });
  }
  const pendencias = texto(dados, 'pendencias', 8 * 260)
    .split('\n')
    .map((linha) => linha.replace(/^[-•]\s*/, '').trim())
    .filter(Boolean)
    .slice(0, 8)
    .map((linha) => linha.slice(0, 260));
  const conteudo: DnaSalvo = { versaoDoEsquema: 1, mensagemCentral, itens, pendencias };
  if (JSON.stringify(conteudo) === JSON.stringify(atual.conteudo))
    return { situacao: 'ok', mensagem: 'Nada mudou desde a última versão.' };
  try {
    await (await fonteDaSessao()).dna.salvarEditado(versaoBase, conteudo);
  } catch (erro) {
    return { situacao: 'erro', mensagem: mensagemDaFalha(erro, 'editar') };
  }
  revalidatePath('/', 'layout');
  redirect('/dna-de-comunicacao?aviso=editado');
}

export async function aprovarDnaAcao(_anterior: EstadoDoFormulario, dados: FormData): Promise<EstadoDoFormulario> {
  await exigirPessoa();
  const versao = Number(dados.get('versao'));
  if (!Number.isInteger(versao) || versao < 1) return { situacao: 'erro', mensagem: 'Versão desconhecida. Recarregue a página.' };
  try {
    await (await fonteDaSessao()).dna.aprovar(versao);
  } catch (erro) {
    return { situacao: 'erro', mensagem: mensagemDaFalha(erro, 'aprovar') };
  }
  revalidatePath('/', 'layout');
  redirect('/dna-de-comunicacao?aviso=aprovado');
}

export async function restaurarDnaAcao(_anterior: EstadoDoFormulario, dados: FormData): Promise<EstadoDoFormulario> {
  await exigirPessoa();
  const versaoBase = Number(dados.get('versao'));
  const versaoAntiga = Number(dados.get('versaoAntiga'));
  try {
    await (await fonteDaSessao()).dna.restaurar(versaoBase, versaoAntiga);
  } catch (erro) {
    return { situacao: 'erro', mensagem: mensagemDaFalha(erro, 'restaurar') };
  }
  revalidatePath('/', 'layout');
  redirect('/dna-de-comunicacao?aviso=restaurado');
}
