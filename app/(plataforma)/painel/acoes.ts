'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { EstadoDoFormulario } from '@/src/interface/Formulario';
import { podeAprovar, tituloDaSecao } from '@/src/nucleo/conteudo';
import { aplicarEdicao, limparTitulo } from '@/src/nucleo/editor-de-conteudo';
import { FalhaNoBanco, fonteDaSessao } from '@/src/servidor/fontes';
import { exigirEquipe } from '@/src/servidor/sessao';

/**
 * Ações do painel de conteúdo. O banco confere de novo cada permissão
 * (equipe edita; só a autora aprova e devolve), e cada mudança vira uma
 * versão no histórico.
 */

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function texto(dados: FormData, nome: string): string | null {
  const valor = dados.get(nome);
  return typeof valor === 'string' ? valor : null;
}

function inteiro(dados: FormData, nome: string): number | null {
  const valor = Number(texto(dados, nome));
  return Number.isInteger(valor) && valor >= 1 ? valor : null;
}

function mensagemDaFalha(erro: unknown, acao: string): string {
  const recusa = erro instanceof FalhaNoBanco ? erro.recusa : null;
  if (recusa === 'conflito_de_versao') {
    return 'Este item mudou enquanto você editava: outra pessoa salvou uma versão nova. Copie o que escreveu, abra a versão atual e refaça a mudança.';
  }
  if (recusa === 'so_a_autora_aprova' || recusa === 'so_a_autora_devolve')
    return 'Só a Aliny aprova ou retira a aprovação do conteúdo.';
  if (recusa === 'nao_encontrado' || recusa === 'versao_nao_encontrada') return 'Não encontramos este item ou esta versão.';
  console.warn(`painel: falha ao ${acao} (${erro instanceof Error ? erro.message : 'desconhecida'})`);
  return 'Não conseguimos salvar agora. Tente de novo em alguns minutos.';
}

function atualizarTelas() {
  revalidatePath('/', 'layout');
}

export async function salvarConteudoAcao(_anterior: EstadoDoFormulario, dados: FormData): Promise<EstadoDoFormulario> {
  const contexto = await exigirEquipe();
  const id = texto(dados, 'id') ?? '';
  const versao = inteiro(dados, 'versao');
  const aprovar = texto(dados, 'intencao') === 'salvar-e-aprovar';
  if (!ID.test(id) || !versao) return { situacao: 'erro', mensagem: 'Formulário incompleto. Recarregue a página.' };
  if (aprovar && !podeAprovar(contexto.perfil.papel)) return { situacao: 'erro', mensagem: 'Só a Aliny aprova o conteúdo.' };

  const titulo = limparTitulo(texto(dados, 'titulo'));
  if (!titulo) return { situacao: 'erro', mensagem: 'Escreva um título com até 200 caracteres.' };

  const fonte = await fonteDaSessao();
  let aviso: string;
  try {
    const atual = await fonte.conteudo.item(id);
    if (!atual) return { situacao: 'erro', mensagem: 'Não encontramos este item.' };
    if (atual.versao !== versao)
      return { situacao: 'erro', mensagem: mensagemDaFalha(new FalhaNoBanco('versao', 'conflito_de_versao'), 'salvar') };

    const edicao = aplicarEdicao(atual.dados, (nome) => texto(dados, nome));
    if (!edicao.ok) return { situacao: 'erro', mensagem: edicao.erro };

    const mudou = titulo !== atual.titulo || JSON.stringify(edicao.dados) !== JSON.stringify(atual.dados);
    if (!mudou && !aprovar) return { situacao: 'ok', mensagem: 'Nada mudou desde a última versão.' };
    if (!mudou && aprovar) {
      if (atual.situacao === 'aprovado') return { situacao: 'ok', mensagem: 'Este item já está aprovado.' };
      await fonte.conteudo.aprovar([id]);
      aviso = 'aprovado';
    } else {
      await fonte.conteudo.salvar({ id, versaoEsperada: versao, titulo, dados: edicao.dados, aprovar });
      aviso = aprovar ? 'aprovado' : 'salvo';
    }
  } catch (erro) {
    return { situacao: 'erro', mensagem: mensagemDaFalha(erro, 'salvar') };
  }
  atualizarTelas();
  redirect(`/painel/item/${id}?aviso=${aviso}`);
}

export async function aprovarItemAcao(_anterior: EstadoDoFormulario, dados: FormData): Promise<EstadoDoFormulario> {
  const contexto = await exigirEquipe();
  const id = texto(dados, 'id') ?? '';
  if (!ID.test(id)) return { situacao: 'erro', mensagem: 'Formulário incompleto. Recarregue a página.' };
  if (!podeAprovar(contexto.perfil.papel)) return { situacao: 'erro', mensagem: 'Só a Aliny aprova o conteúdo.' };
  try {
    const aprovados = await (await fonteDaSessao()).conteudo.aprovar([id]);
    if (aprovados === 0) return { situacao: 'ok', mensagem: 'Este item já estava aprovado.' };
  } catch (erro) {
    return { situacao: 'erro', mensagem: mensagemDaFalha(erro, 'aprovar') };
  }
  atualizarTelas();
  redirect(`/painel/item/${id}?aviso=aprovado`);
}

export async function devolverItemAcao(_anterior: EstadoDoFormulario, dados: FormData): Promise<EstadoDoFormulario> {
  const contexto = await exigirEquipe();
  const id = texto(dados, 'id') ?? '';
  if (!ID.test(id)) return { situacao: 'erro', mensagem: 'Formulário incompleto. Recarregue a página.' };
  if (!podeAprovar(contexto.perfil.papel)) return { situacao: 'erro', mensagem: 'Só a Aliny retira a aprovação.' };
  try {
    const devolvido = await (await fonteDaSessao()).conteudo.devolver(id);
    if (!devolvido) return { situacao: 'ok', mensagem: 'Este item já não estava aprovado.' };
  } catch (erro) {
    return { situacao: 'erro', mensagem: mensagemDaFalha(erro, 'devolver') };
  }
  atualizarTelas();
  redirect(`/painel/item/${id}?aviso=devolvido`);
}

export async function aprovarSecaoAcao(_anterior: EstadoDoFormulario, dados: FormData): Promise<EstadoDoFormulario> {
  const contexto = await exigirEquipe();
  const secao = texto(dados, 'secao') ?? '';
  if (!tituloDaSecao(secao)) return { situacao: 'erro', mensagem: 'Seção desconhecida. Recarregue a página.' };
  if (!podeAprovar(contexto.perfil.papel)) return { situacao: 'erro', mensagem: 'Só a Aliny aprova o conteúdo.' };
  if (texto(dados, 'confirmacao') !== 'sim') {
    return { situacao: 'erro', mensagem: 'Marque a confirmação de que revisou os itens da seção.' };
  }
  let aprovados: number;
  try {
    const fonte = await fonteDaSessao();
    const pendentes = (await fonte.conteudo.resumos(secao)).filter((item) => item.situacao === 'aguardando_aprovacao');
    if (pendentes.length === 0) return { situacao: 'ok', mensagem: 'Nenhum item desta seção aguarda aprovação.' };
    aprovados = await fonte.conteudo.aprovar(pendentes.map((item) => item.id));
  } catch (erro) {
    return { situacao: 'erro', mensagem: mensagemDaFalha(erro, 'aprovar a seção') };
  }
  atualizarTelas();
  redirect(`/painel/${secao}?aprovados=${aprovados}`);
}

export async function restaurarVersaoAcao(_anterior: EstadoDoFormulario, dados: FormData): Promise<EstadoDoFormulario> {
  await exigirEquipe();
  const id = texto(dados, 'id') ?? '';
  const versaoEsperada = inteiro(dados, 'versao');
  const versaoAntiga = inteiro(dados, 'versaoAntiga');
  if (!ID.test(id) || !versaoEsperada || !versaoAntiga) {
    return { situacao: 'erro', mensagem: 'Formulário incompleto. Recarregue a página.' };
  }
  try {
    await (await fonteDaSessao()).conteudo.restaurar({ id, versaoEsperada, versaoAntiga });
  } catch (erro) {
    return { situacao: 'erro', mensagem: mensagemDaFalha(erro, 'restaurar') };
  }
  atualizarTelas();
  redirect(`/painel/item/${id}?aviso=restaurado`);
}
