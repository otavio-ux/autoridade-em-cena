'use server';

import { redirect } from 'next/navigation';
import { VERSAO_DOS_TERMOS } from '@/src/nucleo/marca';
import { limparNome } from '@/src/nucleo/textos';
import { fonteDaSessao } from '@/src/servidor/fontes';
import { exigirPessoaComAcesso } from '@/src/servidor/sessao';

export interface EstadoDasBoasVindas {
  erroNoNome: string | null;
  erroNosTermos: string | null;
  erroGeral: string | null;
  nome: string;
}

export async function registrarBoasVindasAcao(
  _anterior: EstadoDasBoasVindas,
  dados: FormData,
): Promise<EstadoDasBoasVindas> {
  await exigirPessoaComAcesso();
  const digitado = String(dados.get('nome') ?? '').slice(0, 200);
  const nome = limparNome(digitado);
  const aceitou = dados.get('termos') === 'sim';
  const estado: EstadoDasBoasVindas = {
    erroNoNome: nome ? null : 'Escreva como podemos te chamar, com até 60 letras.',
    erroNosTermos: aceitou ? null : 'Para começar, é preciso aceitar os Termos de uso e a Política de privacidade.',
    erroGeral: null,
    nome: digitado,
  };
  if (!nome || !aceitou) return estado;

  try {
    const fonte = await fonteDaSessao();
    await fonte.registrarBoasVindas(nome, VERSAO_DOS_TERMOS);
  } catch {
    return { ...estado, erroGeral: 'Não conseguimos salvar agora. Tente de novo em alguns minutos.' };
  }
  redirect('/primeiros-passos');
}
