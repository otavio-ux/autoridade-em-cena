import { createHash } from 'node:crypto';
import { MENSAGENS_DA_ENTRADA, normalizarCodigo, normalizarEmail, type ListasDePapeis } from '../nucleo/entrada';
import { FalhaNoEmail, type EnvioDeEmail } from './email';
import { FalhaNoBanco, type FonteDaSessao, type FonteDoServidor } from './fontes';

/**
 * Login por código, sem senha.
 *
 * 1. A pessoa digita o e-mail. Se ele tem acesso ativo (ou está na lista de
 *    teste), o Supabase Auth gera um código e o Resend entrega.
 * 2. A pessoa digita o código; o Supabase Auth confere e abre a sessão.
 *
 * A resposta do passo 1 é a mesma para quem tem e quem não tem acesso, para
 * a página não revelar quem comprou. Os limites ficam no banco
 * (registrar_pedido_de_codigo e registrar_tentativa_de_codigo).
 */

/** Só o motivo da falha: mensagens de outras bibliotecas podem repetir dados enviados. */
function descrever(erro: unknown): string {
  if (erro instanceof FalhaNoBanco || erro instanceof FalhaNoEmail) return erro.message;
  return erro instanceof Error ? erro.name : 'desconhecida';
}

/** Resumo (hash) com prefixo próprio: o banco guarda só isto do e-mail e da rede. */
export function resumir(tipo: 'email' | 'rede', valor: string): string {
  return createHash('sha256').update(`autoridade-em-cena:${tipo}:${valor}`).digest('hex');
}

export type RespostaDoPedido =
  | { tipo: 'enviado'; email: string }
  | { tipo: 'aguarde'; segundos: number; motivo: 'recente' | 'limite' }
  | { tipo: 'erro'; mensagem: string };

export interface DependenciasDoPedido {
  servidor: FonteDoServidor;
  email: EnvioDeEmail | null;
  emailsDeTeste: ReadonlySet<string>;
  /** Quem é autora ou equipe: o papel é conferido a cada pedido de código dessas pessoas. */
  papeis?: ListasDePapeis;
  registrar: (mensagem: string) => void;
}

export async function pedirCodigo(
  dados: { email: unknown; rede: string },
  deps: DependenciasDoPedido,
): Promise<RespostaDoPedido> {
  const email = normalizarEmail(dados.email);
  if (!email) return { tipo: 'erro', mensagem: MENSAGENS_DA_ENTRADA.emailInvalido };

  try {
    const limite = await deps.servidor.registrarPedido(resumir('email', email), resumir('rede', dados.rede));
    if (!limite.permitido) {
      return { tipo: 'aguarde', segundos: limite.esperarSegundos, motivo: limite.motivo ?? 'limite' };
    }

    let situacao = await deps.servidor.situacaoParaLogin(email);
    if (deps.emailsDeTeste.has(email)) {
      const usuarioId = situacao?.usuarioId ?? (await deps.servidor.criarPessoa(email));
      await deps.servidor.garantirAcessoDeTeste(usuarioId);
      situacao = { usuarioId, acessoAtivo: true };
    }

    if (!situacao?.acessoAtivo) {
      deps.registrar('entrada: código pedido para um e-mail sem acesso ativo');
      return { tipo: 'enviado', email };
    }

    // O perfil de quem é da equipe ou autora pode ter nascido depois da última publicação.
    const papeis = deps.papeis;
    if (papeis && (papeis.autoras.has(email) || papeis.equipe.has(email))) {
      await deps.servidor
        .sincronizarPapeis([...papeis.autoras], [...papeis.equipe])
        .catch((erro: unknown) => deps.registrar(`entrada: falha ao conferir o papel (${descrever(erro)})`));
    }
    if (!deps.email) {
      deps.registrar('entrada: envio de e-mail desligado (faltam RESEND_API_KEY ou EMAIL_REMETENTE)');
      return { tipo: 'erro', mensagem: MENSAGENS_DA_ENTRADA.falhaNoEnvio };
    }

    const codigo = await deps.servidor.gerarCodigo(email);
    await deps.email.enviarCodigo({
      para: email,
      codigo,
      chaveDeIdempotencia: `codigo-de-entrada/${resumir('email', `${email}:${codigo}`)}`,
    });
    return { tipo: 'enviado', email };
  } catch (erro) {
    deps.registrar(`entrada: falha ao pedir código (${descrever(erro)})`);
    return { tipo: 'erro', mensagem: MENSAGENS_DA_ENTRADA.falhaNoEnvio };
  }
}

export type RespostaDaConferencia =
  | { tipo: 'entrou' }
  | { tipo: 'erro'; mensagem: string; pedirOutro: boolean };

export interface DependenciasDaConferencia {
  servidor: FonteDoServidor;
  sessao: Pick<FonteDaSessao, 'conferirCodigo'>;
  registrar: (mensagem: string) => void;
}

export async function conferirCodigo(
  dados: { email: unknown; codigo: unknown },
  deps: DependenciasDaConferencia,
): Promise<RespostaDaConferencia> {
  const email = normalizarEmail(dados.email);
  if (!email) return { tipo: 'erro', mensagem: MENSAGENS_DA_ENTRADA.semCodigoPedido, pedirOutro: true };
  const codigo = normalizarCodigo(dados.codigo);
  if (!codigo) return { tipo: 'erro', mensagem: MENSAGENS_DA_ENTRADA.codigoInvalido, pedirOutro: false };

  try {
    const emailHash = resumir('email', email);
    const tentativa = await deps.servidor.registrarTentativa(emailHash);
    if (!tentativa.permitido) {
      return {
        tipo: 'erro',
        mensagem: tentativa.motivo === 'tentativas' ? MENSAGENS_DA_ENTRADA.tentativas : MENSAGENS_DA_ENTRADA.codigoVencido,
        pedirOutro: true,
      };
    }
    if ((await deps.sessao.conferirCodigo(email, codigo)) !== 'certo') {
      return { tipo: 'erro', mensagem: MENSAGENS_DA_ENTRADA.codigoIncorreto, pedirOutro: false };
    }
    await deps.servidor.marcarCodigoComoUsado(emailHash);
    return { tipo: 'entrou' };
  } catch (erro) {
    deps.registrar(`entrada: falha ao conferir código (${descrever(erro)})`);
    return { tipo: 'erro', mensagem: MENSAGENS_DA_ENTRADA.falhaNaConferencia, pedirOutro: false };
  }
}
