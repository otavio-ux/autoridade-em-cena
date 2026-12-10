import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';

/**
 * Banco de verdade para os testes: PostgreSQL embutido (PGlite) com a
 * imitação mínima do Supabase e todas as migrações, na ordem do nome.
 */

const RAIZ = join(import.meta.dirname, '..', '..');

export const MIGRACOES = readdirSync(join(RAIZ, 'supabase', 'migrations'))
  .filter((nome) => nome.endsWith('.sql'))
  .sort();

export type Papel = 'anon' | 'authenticated' | 'service_role';

export interface BancoDeTeste {
  banco: PGlite;
  /** Consulta como dona do banco (sem segurança por linha). */
  linhas<T = Record<string, unknown>>(sql: string, parametros?: unknown[]): Promise<T[]>;
  /** Consulta com o papel e a pessoa logada, como o Supabase faz com o token da sessão. */
  como<T = Record<string, unknown>>(
    quem: { papel: Papel; usuario?: string | null },
    sql: string,
    parametros?: unknown[],
  ): Promise<T[]>;
  /** Cria uma pessoa no "Supabase Auth" e devolve o id. */
  novaPessoa(email: string): Promise<string>;
}

export async function bancoDeTeste(): Promise<BancoDeTeste> {
  const banco = new PGlite();
  await banco.exec(readFileSync(join(RAIZ, 'testes', 'apoio', 'supabase-de-teste.sql'), 'utf8'));
  for (const nome of MIGRACOES) {
    await banco.exec(readFileSync(join(RAIZ, 'supabase', 'migrations', nome), 'utf8'));
  }

  async function linhas<T>(sql: string, parametros: unknown[] = []): Promise<T[]> {
    return (await banco.query<T>(sql, parametros)).rows;
  }

  async function como<T>(quem: { papel: Papel; usuario?: string | null }, sql: string, parametros: unknown[] = []) {
    // A troca de papel e a consulta ficam numa transação só, como no Supabase.
    return banco.transaction(async (transacao) => {
      await transacao.query("select set_config('request.jwt.claim.sub', $1, true)", [quem.usuario ?? '']);
      await transacao.exec(`set local role ${quem.papel}`);
      return (await transacao.query<T>(sql, parametros)).rows;
    });
  }

  async function novaPessoa(email: string): Promise<string> {
    const [linha] = await linhas<{ id: string }>(
      'insert into auth.users (email, email_confirmed_at) values ($1, now()) returning id',
      [email],
    );
    if (!linha) throw new Error('usuário não criado');
    return linha.id;
  }

  return { banco, linhas, como, novaPessoa };
}

/** Mensagem do erro de uma consulta (ou vazio, se não houve erro). */
export async function erroDe(acao: () => Promise<unknown>): Promise<string> {
  try {
    await acao();
    return '';
  } catch (erro) {
    return erro instanceof Error ? erro.message : String(erro);
  }
}
