'use server';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { lerEmailsDeTeste, lerListasDePapeis, MENSAGENS_DA_ENTRADA } from '@/src/nucleo/entrada';
import { tempoDeEspera } from '@/src/nucleo/textos';
import { conferirCodigo, pedirCodigo, type RespostaDoPedido } from '@/src/servidor/entrada';
import { envioDeEmail, fonteDaSessao, fonteDoServidor } from '@/src/servidor/fontes';
import { COOKIE_DA_ENTRADA, type EstadoDaEntrada } from './estado';

/**
 * Ações da página de entrada. O e-mail do passo 1 fica num cookie só da
 * página de entrada (15 minutos), para o passo 2 sobreviver a uma troca de
 * aplicativo no celular sem colocar o e-mail no endereço da página.
 */

const OPCOES_DO_COOKIE = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/entrar',
  maxAge: 15 * 60,
};

async function enderecoDeRede(): Promise<string> {
  const cabecalhos = await headers();
  return cabecalhos.get('x-forwarded-for')?.split(',')[0]?.trim() || cabecalhos.get('x-real-ip') || 'desconhecido';
}

async function pedir(email: unknown): Promise<RespostaDoPedido> {
  return pedirCodigo(
    { email, rede: await enderecoDeRede() },
    {
      servidor: await fonteDoServidor(),
      email: envioDeEmail(),
      emailsDeTeste: lerEmailsDeTeste(process.env.EMAILS_COM_ACESSO_DE_TESTE),
      papeis: lerListasDePapeis(process.env),
      registrar: (mensagem) => console.warn(mensagem),
    },
  );
}

function mensagemDeEspera(resposta: Extract<RespostaDoPedido, { tipo: 'aguarde' }>): string {
  return resposta.motivo === 'recente'
    ? `Você acabou de pedir um código. Espere ${tempoDeEspera(resposta.segundos)} para pedir outro.`
    : `Foram muitos pedidos de código. Tente de novo em ${tempoDeEspera(resposta.segundos)}.`;
}

export async function pedirCodigoAcao(_anterior: EstadoDaEntrada, dados: FormData): Promise<EstadoDaEntrada> {
  const digitado = String(dados.get('email') ?? '').slice(0, 300);
  const resposta = await pedir(digitado);
  if (resposta.tipo === 'erro') return { erro: resposta.mensagem, aviso: null, email: digitado, pedirOutro: false };
  if (resposta.tipo === 'aguarde') return { erro: mensagemDeEspera(resposta), aviso: null, email: digitado, pedirOutro: false };
  (await cookies()).set(COOKIE_DA_ENTRADA, resposta.email, OPCOES_DO_COOKIE);
  redirect('/entrar');
}

export async function reenviarCodigoAcao(_anterior: EstadoDaEntrada): Promise<EstadoDaEntrada> {
  const loja = await cookies();
  const email = loja.get(COOKIE_DA_ENTRADA)?.value;
  if (!email) return { erro: MENSAGENS_DA_ENTRADA.semCodigoPedido, aviso: null, email: null, pedirOutro: true };
  const resposta = await pedir(email);
  if (resposta.tipo === 'erro') return { erro: resposta.mensagem, aviso: null, email: null, pedirOutro: false };
  if (resposta.tipo === 'aguarde') return { erro: mensagemDeEspera(resposta), aviso: null, email: null, pedirOutro: false };
  loja.set(COOKIE_DA_ENTRADA, resposta.email, OPCOES_DO_COOKIE);
  return { erro: null, aviso: 'Se o e-mail tiver acesso, um código novo chega em até 1 minuto. Use o do e-mail mais recente.', email: null, pedirOutro: false };
}

export async function conferirCodigoAcao(_anterior: EstadoDaEntrada, dados: FormData): Promise<EstadoDaEntrada> {
  const loja = await cookies();
  const email = loja.get(COOKIE_DA_ENTRADA)?.value;
  const codigo = String(dados.get('codigo') ?? '').slice(0, 40);
  const resposta = await conferirCodigo(
    { email, codigo },
    { servidor: await fonteDoServidor(), sessao: await fonteDaSessao(), registrar: (mensagem) => console.warn(mensagem) },
  );
  if (resposta.tipo === 'erro') {
    return { erro: resposta.mensagem, aviso: null, email: null, codigo: resposta.pedirOutro ? null : codigo, pedirOutro: resposta.pedirOutro };
  }
  loja.delete({ name: COOKIE_DA_ENTRADA, path: '/entrar' });
  redirect('/');
}

export async function trocarEmailAcao(): Promise<void> {
  (await cookies()).delete({ name: COOKIE_DA_ENTRADA, path: '/entrar' });
  redirect('/entrar');
}
