import 'server-only';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { podeEditar } from '../nucleo/conteudo';
import { fonteDaSessao, type Acesso, type Perfil, type Pessoa } from './fontes';

/**
 * Camada de acesso aos dados da pessoa logada.
 *
 * Toda página e toda ação da área do cliente chamam exigirPessoa(): sem
 * sessão, vai para a entrada; sem acesso ativo, para a página que explica;
 * sem o aceite dos termos, para as boas-vindas. O layout não faz essa
 * conferência sozinho, porque não roda de novo a cada navegação.
 */

export interface Contexto {
  pessoa: Pessoa;
  perfil: Perfil;
  acesso: Acesso | null;
}

export interface ContextoCompleto extends Contexto {
  acesso: Acesso;
}

export const lerContexto = cache(async (): Promise<Contexto | null> => {
  const fonte = await fonteDaSessao();
  const pessoa = await fonte.pessoa();
  if (!pessoa) return null;
  const [perfil, acesso] = await Promise.all([fonte.perfil(), fonte.acessoAtivo(new Date())]);
  if (!perfil) return null;
  return { pessoa, perfil, acesso };
});

export async function exigirPessoa(): Promise<ContextoCompleto> {
  const contexto = await lerContexto();
  if (!contexto) redirect('/entrar');
  if (!contexto.acesso) redirect('/sem-acesso');
  if (!contexto.perfil.termosAceitosEm) redirect('/boas-vindas');
  return contexto as ContextoCompleto;
}

/** Para as boas-vindas: precisa de sessão e de acesso, mas ainda não do aceite. */
export async function exigirPessoaComAcesso(): Promise<ContextoCompleto> {
  const contexto = await lerContexto();
  if (!contexto) redirect('/entrar');
  if (!contexto.acesso) redirect('/sem-acesso');
  return contexto as ContextoCompleto;
}

/** Para o painel de conteúdo: só equipe e autora. Para as outras pessoas, a página não existe. */
export async function exigirEquipe(): Promise<ContextoCompleto> {
  const contexto = await exigirPessoa();
  if (!podeEditar(contexto.perfil.papel)) notFound();
  return contexto;
}
