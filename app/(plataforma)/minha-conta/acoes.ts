'use server';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { EstadoDoFormulario } from '@/src/interface/Formulario';
import { limparNome } from '@/src/nucleo/textos';
import { fonteDaSessao, fonteDoServidor } from '@/src/servidor/fontes';
import { exigirPessoa, lerContexto } from '@/src/servidor/sessao';

export async function salvarNomeAcao(_anterior: EstadoDoFormulario, dados: FormData): Promise<EstadoDoFormulario> {
  await exigirPessoa();
  const nome = limparNome(dados.get('nome'));
  if (!nome) return { situacao: 'erro', mensagem: 'Escreva um nome com até 60 letras.' };
  try {
    await (await fonteDaSessao()).atualizarNome(nome);
  } catch {
    return { situacao: 'erro', mensagem: 'Não conseguimos salvar agora. Tente de novo em alguns minutos.' };
  }
  revalidatePath('/', 'layout');
  return { situacao: 'ok', mensagem: 'Nome salvo.' };
}

/**
 * Exclusão da conta (LGPD): apaga a pessoa no Supabase Auth e, em cascata,
 * perfil, acessos e progresso. Vale também para quem está sem acesso ativo.
 */
export async function excluirContaAcao(_anterior: EstadoDoFormulario, dados: FormData): Promise<EstadoDoFormulario> {
  const contexto = await lerContexto();
  if (!contexto) redirect('/entrar');
  if (dados.get('confirmacao') !== 'sim') {
    return { situacao: 'erro', mensagem: 'Marque a confirmação para excluir a conta.' };
  }
  try {
    await (await fonteDoServidor()).excluirPessoa(contexto.pessoa.id);
  } catch (erro) {
    console.warn(`conta: falha ao excluir (${erro instanceof Error ? erro.name : 'desconhecida'})`);
    return { situacao: 'erro', mensagem: 'Não conseguimos excluir agora. Tente de novo em alguns minutos.' };
  }
  await (await fonteDaSessao()).sair().catch(() => undefined);
  const loja = await cookies();
  for (const cookie of loja.getAll()) {
    if (cookie.name.startsWith('sb-')) loja.delete(cookie.name);
  }
  redirect('/entrar?conta=excluida');
}
