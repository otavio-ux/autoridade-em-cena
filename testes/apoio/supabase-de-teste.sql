-- Imitação mínima do ambiente do Supabase, usada apenas nos testes.
-- No Supabase real, o esquema "auth", a função auth.uid(), os papéis
-- anon, authenticated e service_role e as permissões padrão já existem.

create schema if not exists auth;

create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text unique,
  email_confirmed_at timestamptz
);

-- No Supabase, auth.uid() lê o usuário do token da sessão.
create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;

create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

grant usage on schema public to anon, authenticated, service_role;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;

-- Como no Supabase: tudo o que for criado no esquema public nasce liberado
-- para os três papéis, e cada migração precisa restringir o que não deve abrir.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
