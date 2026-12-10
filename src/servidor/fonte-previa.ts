import 'server-only';
import { cookies } from 'next/headers';
import type { RegistroDeEtapa } from '../nucleo/jornada';
import { COOKIE_DA_PREVIA, modoDePrevia } from './ambiente';
import type { Acesso, FonteDaSessao, FonteDoServidor, Perfil } from './fontes';

/**
 * Prévia local: uma pessoa de teste guardada na memória do processo, para
 * ver e testar as telas no computador sem Supabase e sem e-mail. O código
 * de entrada da prévia aparece no terminal. Só funciona com modoDePrevia().
 */

const PESSOA = { id: '00000000-0000-4000-8000-000000000001', email: 'pessoa@previa.local' };

interface Estado {
  perfil: Perfil;
  acesso: Acesso;
  etapas: RegistroDeEtapa[];
  codigos: Map<string, string>;
}

function estadoInicial(): Estado {
  const agora = new Date();
  const fim = new Date(agora);
  fim.setMonth(fim.getMonth() + 12);
  // PREVIA_ETAPAS=1,2 começa com essas etapas concluídas (para ver o progresso).
  const concluidas = (process.env.PREVIA_ETAPAS ?? '')
    .split(',')
    .map(Number)
    .filter((numero) => numero >= 1 && numero <= 6);
  return {
    perfil: {
      email: PESSOA.email,
      nome: process.env.PREVIA_NOME ?? null,
      papel: 'cliente',
      termosVersao: process.env.PREVIA_NOME ? 'previa' : null,
      termosAceitosEm: process.env.PREVIA_NOME ? agora.toISOString() : null,
      criadoEm: agora.toISOString(),
    },
    acesso: { origem: 'teste', inicio: agora.toISOString(), fim: fim.toISOString() },
    etapas: concluidas.map((etapa) => ({ etapa, iniciadaEm: agora.toISOString(), concluidaEm: agora.toISOString() })),
    codigos: new Map(),
  };
}

const global = globalThis as typeof globalThis & { __estadoDaPrevia?: Estado };

function estado(): Estado {
  if (!modoDePrevia()) throw new Error('prévia local desligada');
  global.__estadoDaPrevia ??= estadoInicial();
  return global.__estadoDaPrevia;
}

export async function fonteDaSessaoDaPrevia(): Promise<FonteDaSessao> {
  const loja = await cookies();
  const logado = () => loja.get(COOKIE_DA_PREVIA)?.value === PESSOA.id;
  return {
    async pessoa() {
      return logado() ? PESSOA : null;
    },
    async perfil() {
      return logado() ? { ...estado().perfil } : null;
    },
    async acessoAtivo(agora) {
      const acesso = estado().acesso;
      return logado() && new Date(acesso.fim) > agora ? acesso : null;
    },
    async ultimoAcesso() {
      return logado() ? estado().acesso : null;
    },
    async etapas() {
      return logado() ? [...estado().etapas] : [];
    },
    async registrarBoasVindas(nome, versaoDosTermos) {
      const perfil = estado().perfil;
      perfil.nome = nome;
      perfil.termosVersao = versaoDosTermos;
      perfil.termosAceitosEm = new Date().toISOString();
    },
    async atualizarNome(nome) {
      estado().perfil.nome = nome;
    },
    async exportarDados() {
      const { perfil, acesso, etapas } = estado();
      return { perfil, acessos: [acesso], compras: [], etapas_da_configuracao: etapas };
    },
    async conferirCodigo(email, codigo) {
      if (estado().codigos.get(email) !== codigo) return 'errado';
      estado().codigos.delete(email);
      loja.set(COOKIE_DA_PREVIA, PESSOA.id, { httpOnly: true, sameSite: 'lax', path: '/' });
      return 'certo';
    },
    async sair() {
      loja.delete(COOKIE_DA_PREVIA);
    },
  };
}

export function fonteDoServidorDaPrevia(): FonteDoServidor {
  return {
    async registrarPedido() {
      return { permitido: true, motivo: null, esperarSegundos: 0 };
    },
    async registrarTentativa() {
      return { permitido: true, motivo: null };
    },
    async marcarCodigoComoUsado() {},
    async situacaoParaLogin(email) {
      return email === PESSOA.email ? { usuarioId: PESSOA.id, acessoAtivo: true } : null;
    },
    async criarPessoa() {
      return PESSOA.id;
    },
    async garantirAcessoDeTeste() {},
    async gerarCodigo(email) {
      const codigo = String(Math.floor(100000 + Math.random() * 900000));
      estado().codigos.set(email, codigo);
      console.log(`prévia local: código de entrada para ${email}: ${codigo}`);
      return codigo;
    },
    async excluirPessoa() {
      global.__estadoDaPrevia = estadoInicial();
    },
  };
}

export const EMAIL_DA_PREVIA = PESSOA.email;
