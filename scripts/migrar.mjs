/**
 * Aplica as migrações do banco (supabase/migrations) antes de publicar.
 *
 * Roda na publicação de produção da Vercel, que alcança o banco do Supabase.
 * Em qualquer outro lugar, só avisa e sai (MIGRAR_BANCO=1 força). Cada
 * migração roda inteira ou não roda (transação), uma única vez, e fica
 * registrada em supabase_migrations.schema_migrations, a mesma tabela que a
 * CLI e o painel do Supabase usam. Duas publicações ao mesmo tempo esperam
 * uma pela outra. Se uma migração falha, a publicação para e o site
 * continua na versão anterior.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import postgres from 'postgres';

const TRAVA = 7_317_020_002;
const ARQUIVO = /^(\d{14})_([a-z0-9_]+)\.sql$/;

/** E-mails em minúsculas, separados por vírgula (o mesmo formato do login). */
function listaDeEmails(texto) {
  return [...new Set((texto ?? '').split(/[\s,;]+/).map((parte) => parte.trim().toLowerCase()))]
    .filter((email) => /^[^\s@,]+@[^\s@,]+\.[^\s@,]{2,}$/.test(email))
    .join(',');
}

const ambiente = process.env.VERCEL_ENV;
if (ambiente !== 'production' && process.env.MIGRAR_BANCO !== '1') {
  console.log(`migrações: puladas (ambiente ${ambiente ?? 'local'})`);
  process.exit(0);
}

const endereco = process.env.POSTGRES_URL_NON_POOLING;
if (!endereco) {
  console.error('migrações: falta a variável POSTGRES_URL_NON_POOLING (integração do Supabase na Vercel)');
  process.exit(1);
}

const pasta = join(process.cwd(), 'supabase', 'migrations');
const arquivos = readdirSync(pasta)
  .filter((nome) => nome.endsWith('.sql'))
  .sort();
for (const nome of arquivos) {
  if (!ARQUIVO.test(nome)) {
    console.error(`migrações: nome fora do padrão (AAAAMMDDhhmmss_nome.sql): ${nome}`);
    process.exit(1);
  }
}

const sql = postgres(endereco, { max: 1, ssl: 'require', onnotice: false, connect_timeout: 20, idle_timeout: 5 });

try {
  await sql`select pg_advisory_lock(${TRAVA})`;
  await sql.unsafe(`
    create schema if not exists supabase_migrations;
    create table if not exists supabase_migrations.schema_migrations (version text not null primary key);
    alter table supabase_migrations.schema_migrations add column if not exists statements text[];
    alter table supabase_migrations.schema_migrations add column if not exists name text;
  `);
  const aplicadas = new Set((await sql`select version from supabase_migrations.schema_migrations`).map((linha) => linha.version));

  let novas = 0;
  for (const nome of arquivos) {
    const [, versao, titulo] = ARQUIVO.exec(nome);
    if (aplicadas.has(versao)) continue;
    const conteudo = readFileSync(join(pasta, nome), 'utf8');
    await sql.begin(async (transacao) => {
      await transacao.unsafe(conteudo);
      await transacao`insert into supabase_migrations.schema_migrations (version, name) values (${versao}, ${titulo})`;
    });
    novas += 1;
    console.log(`migrações: aplicada ${nome}`);
  }
  console.log(`migrações: ${novas} nova(s), ${arquivos.length} no total`);

  // A API do Supabase (PostgREST) guarda o esquema em memória: o aviso faz tabelas e funções novas valerem na hora.
  await sql`notify pgrst, 'reload schema'`;
  console.log('migrações: API avisada para recarregar o esquema');

  // Papéis do painel (autora e equipe), pelas listas de e-mails da Vercel.
  if (process.env.EMAILS_DA_AUTORA !== undefined || process.env.EMAILS_DA_EQUIPE !== undefined) {
    const [linha] = await sql`
      select public.sincronizar_papeis(
        string_to_array(${listaDeEmails(process.env.EMAILS_DA_AUTORA)}, ','),
        string_to_array(${listaDeEmails(process.env.EMAILS_DA_EQUIPE)}, ',')
      ) as alterados`;
    console.log(`papéis: ${linha?.alterados ?? 0} perfil(is) atualizado(s)`);
  }
} catch (erro) {
  // Só o código e a mensagem do banco: o endereço de conexão nunca aparece no registro.
  console.error(`migrações: falhou (${erro?.code ?? 'sem código'}): ${erro?.message ?? erro}`);
  process.exitCode = 1;
} finally {
  await sql`select pg_advisory_unlock(${TRAVA})`.catch(() => undefined);
  await sql.end({ timeout: 5 });
}
