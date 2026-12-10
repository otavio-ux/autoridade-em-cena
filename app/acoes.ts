'use server';

import { redirect } from 'next/navigation';
import { fonteDaSessao } from '@/src/servidor/fontes';

/** Encerra a sessão neste aparelho. */
export async function sair(): Promise<void> {
  const fonte = await fonteDaSessao();
  await fonte.sair().catch(() => undefined);
  redirect('/entrar');
}
