import 'server-only';
import type { RegistroDeEtapa } from '../nucleo/jornada';
import { modoDePrevia } from './ambiente';
import { emailDoResend, type EnvioDeEmail } from './email';

/**
 * De onde vêm os dados: o Supabase, em produção, ou a memória, na prévia
 * local. As páginas e ações só conhecem estas interfaces.
 */

export interface Pessoa {
  id: string;
  email: string;
}

export interface Perfil {
  email: string;
  nome: string | null;
  papel: 'cliente' | 'administradora';
  termosVersao: string | null;
  termosAceitosEm: string | null;
  criadoEm: string;
}

export interface Acesso {
  origem: 'compra' | 'teste';
  inicio: string;
  fim: string;
}

/** Dados da pessoa logada, com as permissões dela (segurança por linha). */
export interface FonteDaSessao {
  pessoa(): Promise<Pessoa | null>;
  perfil(): Promise<Perfil | null>;
  acessoAtivo(agora: Date): Promise<Acesso | null>;
  /** O acesso mais recente, ativo ou não. */
  ultimoAcesso(): Promise<Acesso | null>;
  etapas(): Promise<RegistroDeEtapa[]>;
  registrarBoasVindas(nome: string, versaoDosTermos: string): Promise<void>;
  atualizarNome(nome: string): Promise<void>;
  exportarDados(): Promise<unknown>;
  /** Confere o código do e-mail e, se estiver certo, abre a sessão (cookies). */
  conferirCodigo(email: string, codigo: string): Promise<'certo' | 'errado'>;
  sair(): Promise<void>;
}

export interface ResultadoDoPedido {
  permitido: boolean;
  motivo: 'recente' | 'limite' | null;
  esperarSegundos: number;
}

export interface ResultadoDaTentativa {
  permitido: boolean;
  motivo: 'vencido' | 'tentativas' | null;
}

/** Operações que só o servidor faz, com a chave secreta. */
export interface FonteDoServidor {
  registrarPedido(emailHash: string, redeHash: string): Promise<ResultadoDoPedido>;
  registrarTentativa(emailHash: string): Promise<ResultadoDaTentativa>;
  marcarCodigoComoUsado(emailHash: string): Promise<void>;
  situacaoParaLogin(email: string): Promise<{ usuarioId: string; acessoAtivo: boolean } | null>;
  /** Cria a pessoa no Supabase Auth (o perfil nasce junto) e devolve o id. */
  criarPessoa(email: string): Promise<string>;
  garantirAcessoDeTeste(usuarioId: string): Promise<void>;
  /** Gera o código de 6 números do Supabase Auth para o e-mail. */
  gerarCodigo(email: string): Promise<string>;
  excluirPessoa(usuarioId: string): Promise<void>;
}

export class FalhaNoBanco extends Error {
  constructor(readonly motivo: string) {
    super(`banco: ${motivo}`);
    this.name = 'FalhaNoBanco';
  }
}

export async function fonteDaSessao(): Promise<FonteDaSessao> {
  if (modoDePrevia()) return (await import('./fonte-previa')).fonteDaSessaoDaPrevia();
  return (await import('./fonte-supabase')).fonteDaSessaoDoSupabase();
}

export async function fonteDoServidor(): Promise<FonteDoServidor> {
  if (modoDePrevia()) return (await import('./fonte-previa')).fonteDoServidorDaPrevia();
  return (await import('./fonte-supabase')).fonteDoServidorDoSupabase();
}

/** Envio do e-mail do código: o Resend em produção; na prévia local, o código só aparece no terminal. */
export function envioDeEmail(): EnvioDeEmail | null {
  if (modoDePrevia()) return { enviarCodigo: async () => undefined };
  return emailDoResend();
}
