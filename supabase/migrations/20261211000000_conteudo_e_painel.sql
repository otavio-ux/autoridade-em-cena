-- =====================================================================
-- Autoridade em Cena: conteúdo da Aliny e painel de aprovação (fase 2)
-- =====================================================================
-- O conteúdo da metodologia (perguntas, critérios, fichas, comandos,
-- exercícios) vem do Documento-Mestre PALCO. Pelo controle editorial do
-- próprio documento, só a autora aprova o que chega aos clientes.
--
-- Papéis:
-- * cliente: usa a plataforma;
-- * equipe: abre o painel, revisa e edita (a edição volta a aguardar);
-- * autora: tudo o que a equipe faz, e também aprova e devolve.
--
-- Quem vê o conteúdo:
-- * cliente: só o aprovado;
-- * acesso de teste, equipe e autora: também o que aguarda aprovação,
--   com aviso na tela;
-- * equipe e autora: o histórico de versões.

-- ---------------------------------------------------------------------
-- Papéis
-- ---------------------------------------------------------------------
update public.perfis set papel = 'equipe' where papel = 'administradora';
alter table public.perfis drop constraint perfis_papel_check;
alter table public.perfis add constraint perfis_papel_check check (papel in ('cliente', 'equipe', 'autora'));

create function public.eh_da_equipe()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.perfis where id = (select auth.uid()) and papel in ('equipe', 'autora')
  );
$$;

create function public.eh_autora()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.perfis where id = (select auth.uid()) and papel = 'autora');
$$;

-- Acesso de teste, equipe e autora veem o conteúdo que aguarda aprovação.
create function public.ve_conteudo_em_aprovacao()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.eh_da_equipe() or exists (
    select 1 from public.acessos
     where usuario_id = (select auth.uid())
       and origem = 'teste'
       and encerrado_em is null
       and inicio <= now()
       and fim > now()
  );
$$;

-- O servidor define os papéis a partir das listas de e-mails na Vercel.
-- Quem está nas duas listas fica como autora.
create function public.sincronizar_papeis(p_autoras text[], p_equipe text[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_alterados integer;
begin
  with novos as (
    select id,
           case
             when email = any (coalesce(p_autoras, '{}')) then 'autora'
             when email = any (coalesce(p_equipe, '{}')) then 'equipe'
             else 'cliente'
           end as papel
      from public.perfis
  )
  update public.perfis p
     set papel = novos.papel, atualizado_em = now()
    from novos
   where novos.id = p.id and p.papel <> novos.papel;
  get diagnostics v_alterados = row_count;
  return v_alterados;
end;
$$;

-- ---------------------------------------------------------------------
-- Conteúdo e histórico
-- ---------------------------------------------------------------------
create table public.conteudos (
  id uuid primary key default gen_random_uuid(),
  secao text not null check (secao ~ '^[a-z_]{2,40}$'),
  chave text not null check (chave ~ '^[A-Za-z0-9_]{1,40}$'),
  ordem integer not null check (ordem >= 0),
  tipo text not null check (tipo ~ '^[a-z_]{2,40}$'),
  titulo text not null check (char_length(titulo) between 1 and 200),
  rotulo text not null check (rotulo in ('base_autoral', 'proposta', 'exemplo_ficticio', 'pendencia')),
  dados jsonb not null check (jsonb_typeof(dados) = 'object'),
  situacao text not null default 'aguardando_aprovacao'
    check (situacao in ('aguardando_aprovacao', 'aprovado', 'arquivado')),
  versao integer not null default 1 check (versao >= 1),
  fonte text,
  aprovado_por uuid references public.perfis (id) on delete set null,
  aprovado_em timestamptz,
  atualizado_por uuid references public.perfis (id) on delete set null,
  atualizado_em timestamptz not null default now(),
  criado_em timestamptz not null default now(),
  unique (secao, chave),
  check ((situacao = 'aprovado') = (aprovado_em is not null))
);

create index conteudos_por_secao on public.conteudos (secao, ordem);

comment on table public.conteudos is
  'Conteúdo da metodologia (Documento-Mestre PALCO), com situação de aprovação pela autora.';

create table public.versoes_de_conteudo (
  id bigint generated always as identity primary key,
  conteudo_id uuid not null references public.conteudos (id) on delete cascade,
  versao integer not null,
  titulo text not null,
  dados jsonb not null,
  situacao text not null,
  acao text not null check (acao in ('importacao', 'edicao', 'aprovacao', 'devolucao', 'restauracao')),
  alterado_por uuid references public.perfis (id) on delete set null,
  alterado_em timestamptz not null default now(),
  unique (conteudo_id, versao)
);

comment on table public.versoes_de_conteudo is 'Cada versão do conteúdo: importação, edições, aprovações e devoluções.';

alter table public.conteudos enable row level security;
alter table public.versoes_de_conteudo enable row level security;

revoke all on table public.conteudos, public.versoes_de_conteudo from anon, authenticated;
revoke all on sequence public.versoes_de_conteudo_id_seq from anon, authenticated;
grant select on table public.conteudos, public.versoes_de_conteudo to authenticated;

create policy "aprovado para quem tem acesso; em aprovação para teste, equipe e autora" on public.conteudos
  for select to authenticated using (
    situacao = 'aprovado'
    or (situacao = 'aguardando_aprovacao' and public.ve_conteudo_em_aprovacao())
    or public.eh_da_equipe()
  );

create policy "histórico só para equipe e autora" on public.versoes_de_conteudo
  for select to authenticated using (public.eh_da_equipe());

-- ---------------------------------------------------------------------
-- Funções do painel
-- ---------------------------------------------------------------------
create function public.registrar_versao(p_id uuid, p_acao text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.versoes_de_conteudo (conteudo_id, versao, titulo, dados, situacao, acao, alterado_por)
  select id, versao, titulo, dados, situacao, p_acao, (select auth.uid()) from public.conteudos where id = p_id;
$$;

-- Salvar: equipe e autora. Aprovar junto: só a autora.
-- Toda edição gera versão nova; sem aprovação, o item volta a aguardar.
create function public.salvar_conteudo(
  p_id uuid,
  p_versao_esperada integer,
  p_titulo text,
  p_dados jsonb,
  p_aprovar boolean
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := auth.uid();
  v_atual public.conteudos%rowtype;
  v_titulo text := btrim(coalesce(p_titulo, ''));
begin
  if not public.eh_da_equipe() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if p_aprovar and not public.eh_autora() then
    raise exception 'so_a_autora_aprova' using errcode = '42501';
  end if;
  if p_dados is null or jsonb_typeof(p_dados) <> 'object' or pg_column_size(p_dados) > 200000 then
    raise exception 'dados_invalidos' using errcode = '22023';
  end if;
  if char_length(v_titulo) not between 1 and 200 then
    raise exception 'titulo_invalido' using errcode = '22023';
  end if;

  select * into v_atual from public.conteudos where id = p_id for update;
  if not found then
    raise exception 'nao_encontrado' using errcode = 'P0002';
  end if;
  if v_atual.versao <> p_versao_esperada then
    raise exception 'conflito_de_versao' using errcode = '40001';
  end if;

  update public.conteudos
     set titulo = v_titulo,
         dados = p_dados,
         versao = versao + 1,
         situacao = case when p_aprovar then 'aprovado' else 'aguardando_aprovacao' end,
         aprovado_por = case when p_aprovar then v_usuario else null end,
         aprovado_em = case when p_aprovar then now() else null end,
         atualizado_por = v_usuario,
         atualizado_em = now()
   where id = p_id;

  perform public.registrar_versao(p_id, case when p_aprovar then 'aprovacao' else 'edicao' end);
  return v_atual.versao + 1;
end;
$$;

-- Aprovar de uma vez (um item ou uma seção inteira): só a autora.
create function public.aprovar_conteudos(p_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := auth.uid();
  v_id uuid;
  v_aprovados integer := 0;
begin
  if not public.eh_autora() then
    raise exception 'so_a_autora_aprova' using errcode = '42501';
  end if;
  if coalesce(array_length(p_ids, 1), 0) > 500 then
    raise exception 'muitos_itens' using errcode = '22023';
  end if;

  for v_id in
    update public.conteudos
       set situacao = 'aprovado',
           aprovado_por = v_usuario,
           aprovado_em = now(),
           versao = versao + 1,
           atualizado_por = v_usuario,
           atualizado_em = now()
     where id = any (p_ids) and situacao = 'aguardando_aprovacao'
    returning id
  loop
    perform public.registrar_versao(v_id, 'aprovacao');
    v_aprovados := v_aprovados + 1;
  end loop;
  return v_aprovados;
end;
$$;

-- Devolver: tira a aprovação; o item volta a aguardar e sai da vista dos clientes. Só a autora.
create function public.devolver_conteudo(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := auth.uid();
begin
  if not public.eh_autora() then
    raise exception 'so_a_autora_devolve' using errcode = '42501';
  end if;
  update public.conteudos
     set situacao = 'aguardando_aprovacao',
         aprovado_por = null,
         aprovado_em = null,
         versao = versao + 1,
         atualizado_por = v_usuario,
         atualizado_em = now()
   where id = p_id and situacao = 'aprovado';
  if not found then
    return false;
  end if;
  perform public.registrar_versao(p_id, 'devolucao');
  return true;
end;
$$;

-- Restaurar uma versão anterior: vira uma versão nova, aguardando aprovação.
create function public.restaurar_versao(p_id uuid, p_versao_esperada integer, p_versao_antiga integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := auth.uid();
  v_atual integer;
  v_antiga public.versoes_de_conteudo%rowtype;
begin
  if not public.eh_da_equipe() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  select versao into v_atual from public.conteudos where id = p_id for update;
  if not found then
    raise exception 'nao_encontrado' using errcode = 'P0002';
  end if;
  if v_atual <> p_versao_esperada then
    raise exception 'conflito_de_versao' using errcode = '40001';
  end if;
  select * into v_antiga from public.versoes_de_conteudo where conteudo_id = p_id and versao = p_versao_antiga;
  if not found then
    raise exception 'versao_nao_encontrada' using errcode = 'P0002';
  end if;

  update public.conteudos
     set titulo = v_antiga.titulo,
         dados = v_antiga.dados,
         versao = versao + 1,
         situacao = 'aguardando_aprovacao',
         aprovado_por = null,
         aprovado_em = null,
         atualizado_por = v_usuario,
         atualizado_em = now()
   where id = p_id;
  perform public.registrar_versao(p_id, 'restauracao');
  return v_atual + 1;
end;
$$;

-- Histórico com o nome de quem alterou (os perfis das outras pessoas não são legíveis direto).
create function public.historico_de_conteudo(p_id uuid)
returns table (versao integer, acao text, situacao text, titulo text, dados jsonb, alterado_em timestamptz, alterado_por text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.eh_da_equipe() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  return query
    select v.versao, v.acao, v.situacao, v.titulo, v.dados, v.alterado_em, coalesce(p.nome, p.email)
      from public.versoes_de_conteudo v
      left join public.perfis p on p.id = v.alterado_por
     where v.conteudo_id = p_id
     order by v.versao desc
     limit 200;
end;
$$;

revoke all on function public.eh_da_equipe() from public, anon;
revoke all on function public.eh_autora() from public, anon;
revoke all on function public.ve_conteudo_em_aprovacao() from public, anon;
grant execute on function public.eh_da_equipe() to authenticated;
grant execute on function public.eh_autora() to authenticated;
grant execute on function public.ve_conteudo_em_aprovacao() to authenticated;

revoke all on function public.registrar_versao(uuid, text) from public, anon, authenticated;

revoke all on function public.salvar_conteudo(uuid, integer, text, jsonb, boolean) from public, anon;
revoke all on function public.aprovar_conteudos(uuid[]) from public, anon;
revoke all on function public.devolver_conteudo(uuid) from public, anon;
revoke all on function public.restaurar_versao(uuid, integer, integer) from public, anon;
revoke all on function public.historico_de_conteudo(uuid) from public, anon;
grant execute on function public.salvar_conteudo(uuid, integer, text, jsonb, boolean) to authenticated;
grant execute on function public.aprovar_conteudos(uuid[]) to authenticated;
grant execute on function public.devolver_conteudo(uuid) to authenticated;
grant execute on function public.restaurar_versao(uuid, integer, integer) to authenticated;
grant execute on function public.historico_de_conteudo(uuid) to authenticated;

revoke all on function public.sincronizar_papeis(text[], text[]) from public, anon, authenticated;
grant execute on function public.sincronizar_papeis(text[], text[]) to service_role;
