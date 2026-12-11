'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { EstadoDoFormulario } from '@/src/interface/Formulario';
import {
  AVISO_DE_AUTORIZACAO,
  CAMPOS_DA_NARRATIVA,
  CODIGOS_DAS_CATEGORIAS,
  LIMITE_DO_CAMPO,
  LIMITE_DO_TITULO,
  MINIMO_PARA_CONCLUIR,
  precisaDeAutorizacao,
  SITUACOES_DA_NARRATIVA,
  type CamposDaNarrativa,
  type SituacaoDaNarrativa,
} from '@/src/nucleo/narrativas';
import { FalhaNoBanco, fonteDaSessao } from '@/src/servidor/fontes';
import { exigirPessoa } from '@/src/servidor/sessao';

/**
 * Ações do banco de narrativas. Tudo é da própria pessoa e nada passa por
 * IA. O banco confere de novo cada regra (formato, dono e autorização).
 */

const FALHA = 'Não conseguimos salvar agora. Confira a conexão e tente de novo.';
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MENSAGENS_DAS_RECUSAS: Partial<Record<string, string>> = {
  conflito_de_versao: 'Essa história foi salva em outra janela enquanto você editava. Recarregue a página e refaça a mudança.',
  autorizacao_pendente: AVISO_DE_AUTORIZACAO,
  muitos_itens: 'O banco chegou ao limite de 200 histórias. Exclua ou junte histórias antigas para cadastrar novas.',
  nao_encontrado: 'Essa história não existe mais. Volte ao banco de narrativas.',
  dados_invalidos: 'Confira os campos: algum ficou fora do formato esperado.',
  sem_acesso: 'O seu acesso não está ativo.',
  etapa_incompleta: `Cadastre pelo menos ${MINIMO_PARA_CONCLUIR} histórias para concluir esta etapa.`,
};

function mensagemDaFalha(erro: unknown, acao: string): string {
  const conhecida = erro instanceof FalhaNoBanco && erro.recusa ? MENSAGENS_DAS_RECUSAS[erro.recusa] : undefined;
  if (conhecida) return conhecida;
  console.warn(`narrativas: falha ao ${acao} (${erro instanceof Error ? erro.message : 'desconhecida'})`);
  return FALHA;
}

function texto(dados: FormData, nome: string, limite: number): string {
  const valor = dados.get(nome);
  return typeof valor === 'string' ? valor.replace(/\r\n?/g, '\n').trim().slice(0, limite) : '';
}

export async function salvarNarrativaAcao(_anterior: EstadoDoFormulario, dados: FormData): Promise<EstadoDoFormulario> {
  await exigirPessoa();
  const idBruto = texto(dados, 'id', 40);
  const id = idBruto && ID.test(idBruto) ? idBruto : null;
  if (idBruto && !id) return { situacao: 'erro', mensagem: 'História desconhecida. Volte ao banco de narrativas.' };
  const versao = Number(dados.get('versao') ?? 1);
  const categoria = texto(dados, 'categoria', 4);
  const titulo = texto(dados, 'titulo', LIMITE_DO_TITULO).replace(/\s+/g, ' ');
  const situacao = texto(dados, 'situacao', 40) as SituacaoDaNarrativa;

  if (!CODIGOS_DAS_CATEGORIAS.includes(categoria)) return { situacao: 'erro', mensagem: 'Escolha a categoria da história.' };
  if (!titulo) return { situacao: 'erro', mensagem: 'Dê um título para a história, para achar depois.' };
  if (!SITUACOES_DA_NARRATIVA.includes(situacao)) return { situacao: 'erro', mensagem: 'Escolha a situação da história.' };
  if (!Number.isInteger(versao) || versao < 1) return { situacao: 'erro', mensagem: 'Recarregue a página e tente de novo.' };

  const campos: CamposDaNarrativa = {};
  for (const campo of CAMPOS_DA_NARRATIVA) {
    const valor = texto(dados, campo, LIMITE_DO_CAMPO);
    if (valor) campos[campo] = valor;
  }
  if (!campos.fato && !campos.mensagem && !campos.aprendizado) {
    return { situacao: 'erro', mensagem: 'Conte pelo menos o que aconteceu, para a história não ficar só com o título.' };
  }
  if (situacao === 'aprovado_para_publicacao' && precisaDeAutorizacao(campos)) {
    return { situacao: 'erro', mensagem: AVISO_DE_AUTORIZACAO };
  }

  try {
    await (await fonteDaSessao()).narrativas.salvar({ id, versaoEsperada: versao, categoria, titulo, campos, situacao });
  } catch (erro) {
    return { situacao: 'erro', mensagem: mensagemDaFalha(erro, 'salvar') };
  }
  revalidatePath('/', 'layout');
  redirect(`/minhas-narrativas?aviso=${id ? 'salva' : 'criada'}`);
}

export async function excluirNarrativaAcao(_anterior: EstadoDoFormulario, dados: FormData): Promise<EstadoDoFormulario> {
  await exigirPessoa();
  const id = texto(dados, 'id', 40);
  if (!ID.test(id)) return { situacao: 'erro', mensagem: 'História desconhecida. Volte ao banco de narrativas.' };
  if (dados.get('confirmar') !== 'sim') {
    return { situacao: 'erro', mensagem: 'Marque a confirmação para excluir. A história some do banco e não volta.' };
  }
  try {
    await (await fonteDaSessao()).narrativas.excluir(id);
  } catch (erro) {
    return { situacao: 'erro', mensagem: mensagemDaFalha(erro, 'excluir') };
  }
  revalidatePath('/', 'layout');
  redirect('/minhas-narrativas?aviso=excluida');
}

export async function concluirEtapaDasNarrativasAcao(_anterior: EstadoDoFormulario): Promise<EstadoDoFormulario> {
  await exigirPessoa();
  try {
    await (await fonteDaSessao()).narrativas.concluirEtapa();
  } catch (erro) {
    return { situacao: 'erro', mensagem: mensagemDaFalha(erro, 'concluir a etapa') };
  }
  revalidatePath('/', 'layout');
  redirect('/minhas-narrativas?aviso=etapa');
}
