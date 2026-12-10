-- =====================================================================
-- Autoridade em Cena: estrutura inicial (fase 1)
-- =====================================================================
-- Conta e acesso, progresso dos Primeiros passos, limites do login por
-- código e configuração do produto. As tabelas das próximas fases
-- (diagnóstico, DNA de Comunicação, narrativas...) chegam junto com as
-- funcionalidades delas.
--
-- Regras desta base:
-- * Cada linha pessoal só abre para a própria pessoa (segurança por linha).
-- * O navegador nunca escreve direto nas tabelas. A pessoa altera os
--   próprios dados por funções do banco, que conferem quem está logado.
-- * Compras, acessos e limites do login: só o servidor, com a chave secreta.

-- ---------------------------------------------------------------------
-- Perfis: um por pessoa cadastrada no Supabase Auth
-- ---------------------------------------------------------------------
create table public.perfis (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique check (email = lower(email)),
  nome text check (nome is null or char_length(nome) between 1 and 60),
  papel text not null default 'cliente' check (papel in ('cliente', 'administradora')),
  termos_versao text check (termos_versao is null or char_length(termos_versao) between 1 and 40),
  termos_aceitos_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check ((termos_versao is null) = (termos_aceitos_em is null))
);

comment on table public.perfis is 'Nome, e-mail, papel e aceite dos termos de cada pessoa.';

-- O perfil nasce junto com o usuário do Supabase Auth e acompanha o e-mail dele.
create function public.criar_perfil()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is not null then
    insert into public.perfis (id, email)
    values (new.id, lower(new.email))
    on conflict (id) do nothing;
  end if;
  return new;
end;
$$;

create trigger criar_perfil_ao_criar_usuario
  after insert on auth.users
  for each row execute function public.criar_perfil();

create function public.acompanhar_email_do_perfil()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.perfis
     set email = lower(new.email), atualizado_em = now()
   where id = new.id;
  return new;
end;
$$;

create trigger acompanhar_email_ao_mudar_usuario
  after update of email on auth.users
  for each row
  when (new.email is not null and new.email is distinct from old.email)
  execute function public.acompanhar_email_do_perfil();

-- ---------------------------------------------------------------------
-- Configuração do produto (uma linha só, editada pelo painel na fase 6)
-- ---------------------------------------------------------------------
create table public.configuracao (
  id boolean primary key default true check (id),
  preco_em_centavos integer not null check (preco_em_centavos > 0),
  meses_de_acesso smallint not null check (meses_de_acesso between 1 and 60),
  meses_de_acesso_de_teste smallint not null check (meses_de_acesso_de_teste between 1 and 24),
  atualizado_em timestamptz not null default now()
);

comment on table public.configuracao is 'Preço de referência e prazos de acesso. Configuráveis sem mexer no código.';

insert into public.configuracao (preco_em_centavos, meses_de_acesso, meses_de_acesso_de_teste)
values (39700, 12, 12);

-- ---------------------------------------------------------------------
-- Compras e acessos
-- ---------------------------------------------------------------------
-- A compra fica guardada mesmo se a conta for excluída (obrigação fiscal);
-- só perde a ligação com a pessoa.
create table public.compras (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid references public.perfis (id) on delete set null,
  email text not null check (email = lower(email)),
  meio_de_pagamento text,
  referencia_externa text unique,
  valor_em_centavos integer not null check (valor_em_centavos >= 0),
  situacao text not null check (situacao in ('pendente', 'aprovada', 'reembolsada', 'cancelada')),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create index compras_por_usuario on public.compras (usuario_id);

comment on table public.compras is 'Pedidos do checkout (ligado na fase 6).';

create table public.acessos (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references public.perfis (id) on delete cascade,
  origem text not null check (origem in ('compra', 'teste')),
  compra_id uuid references public.compras (id) on delete set null,
  inicio timestamptz not null default now(),
  fim timestamptz not null,
  encerrado_em timestamptz,
  criado_em timestamptz not null default now(),
  check (fim > inicio)
);

create index acessos_por_usuario on public.acessos (usuario_id, fim desc);

comment on table public.acessos is 'Período de acesso à plataforma: pela compra ou de teste.';

-- ---------------------------------------------------------------------
-- Primeiros passos: progresso das seis etapas
-- ---------------------------------------------------------------------
create table public.etapas_da_configuracao (
  usuario_id uuid not null references public.perfis (id) on delete cascade,
  etapa smallint not null check (etapa between 1 and 6),
  iniciada_em timestamptz not null default now(),
  concluida_em timestamptz,
  primary key (usuario_id, etapa),
  check (concluida_em is null or concluida_em >= iniciada_em)
);

comment on table public.etapas_da_configuracao is
  'Quando cada etapa dos Primeiros passos começou e terminou. Gravada pelas funcionalidades de cada etapa.';

-- ---------------------------------------------------------------------
-- Login por código: limites contra abuso
-- ---------------------------------------------------------------------
-- Guarda só resumos (hash) do e-mail e do endereço de rede, por um dia.
create table public.pedidos_de_codigo (
  id bigint generated always as identity primary key,
  email_hash text not null check (email_hash ~ '^[0-9a-f]{64}$'),
  rede_hash text not null check (rede_hash ~ '^[0-9a-f]{64}$'),
  criado_em timestamptz not null default now(),
  tentativas smallint not null default 0 check (tentativas >= 0),
  usado_em timestamptz
);

create index pedidos_por_email on public.pedidos_de_codigo (email_hash, criado_em desc);
create index pedidos_por_rede on public.pedidos_de_codigo (rede_hash, criado_em desc);

comment on table public.pedidos_de_codigo is 'Pedidos de código de login, para limitar repetições. Apagados depois de um dia.';

-- ---------------------------------------------------------------------
-- Segurança por linha e permissões
-- ---------------------------------------------------------------------
alter table public.perfis enable row level security;
alter table public.configuracao enable row level security;
alter table public.compras enable row level security;
alter table public.acessos enable row level security;
alter table public.etapas_da_configuracao enable row level security;
alter table public.pedidos_de_codigo enable row level security;

-- Ninguém de fora do servidor escreve direto nas tabelas.
revoke all on table
  public.perfis,
  public.configuracao,
  public.compras,
  public.acessos,
  public.etapas_da_configuracao,
  public.pedidos_de_codigo
from anon, authenticated;
revoke all on sequence public.pedidos_de_codigo_id_seq from anon, authenticated;

-- A pessoa logada lê só as próprias linhas.
grant select on table public.perfis, public.compras, public.acessos, public.etapas_da_configuracao to authenticated;

create policy "a própria pessoa lê o perfil" on public.perfis
  for select to authenticated using (id = (select auth.uid()));

create policy "a própria pessoa lê as compras" on public.compras
  for select to authenticated using (usuario_id = (select auth.uid()));

create policy "a própria pessoa lê os acessos" on public.acessos
  for select to authenticated using (usuario_id = (select auth.uid()));

create policy "a própria pessoa lê o progresso" on public.etapas_da_configuracao
  for select to authenticated using (usuario_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- Funções da própria pessoa (logada)
-- ---------------------------------------------------------------------
create function public.registrar_boas_vindas(p_nome text, p_versao_dos_termos text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := auth.uid();
  v_nome text := btrim(regexp_replace(coalesce(p_nome, ''), '\s+', ' ', 'g'));
begin
  if v_usuario is null then
    raise exception 'sem_sessao' using errcode = '28000';
  end if;
  if char_length(v_nome) not between 1 and 60 then
    raise exception 'nome_invalido' using errcode = '22023';
  end if;
  if p_versao_dos_termos is null or char_length(p_versao_dos_termos) not between 1 and 40 then
    raise exception 'versao_invalida' using errcode = '22023';
  end if;
  update public.perfis
     set nome = v_nome,
         termos_versao = p_versao_dos_termos,
         termos_aceitos_em = now(),
         atualizado_em = now()
   where id = v_usuario;
  if not found then
    raise exception 'sem_perfil' using errcode = 'P0002';
  end if;
end;
$$;

create function public.atualizar_meu_nome(p_nome text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := auth.uid();
  v_nome text := btrim(regexp_replace(coalesce(p_nome, ''), '\s+', ' ', 'g'));
begin
  if v_usuario is null then
    raise exception 'sem_sessao' using errcode = '28000';
  end if;
  if char_length(v_nome) not between 1 and 60 then
    raise exception 'nome_invalido' using errcode = '22023';
  end if;
  update public.perfis set nome = v_nome, atualizado_em = now() where id = v_usuario;
  if not found then
    raise exception 'sem_perfil' using errcode = 'P0002';
  end if;
end;
$$;

-- Todos os dados da pessoa, para a exportação pedida pela LGPD.
-- Roda com as permissões de quem chama: a segurança por linha vale aqui.
create function public.exportar_meus_dados()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'perfil', (select to_jsonb(p) from public.perfis p where p.id = (select auth.uid())),
    'acessos', coalesce((
      select jsonb_agg(to_jsonb(a) order by a.criado_em)
        from public.acessos a where a.usuario_id = (select auth.uid())
    ), '[]'::jsonb),
    'compras', coalesce((
      select jsonb_agg(to_jsonb(c) order by c.criado_em)
        from public.compras c where c.usuario_id = (select auth.uid())
    ), '[]'::jsonb),
    'etapas_da_configuracao', coalesce((
      select jsonb_agg(to_jsonb(e) order by e.etapa)
        from public.etapas_da_configuracao e where e.usuario_id = (select auth.uid())
    ), '[]'::jsonb)
  );
$$;

-- ---------------------------------------------------------------------
-- Funções do servidor (só com a chave secreta)
-- ---------------------------------------------------------------------

-- Situação de um e-mail no login: se existe a pessoa e se o acesso está ativo.
create function public.acesso_para_login(p_email text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'usuario_id', p.id,
    'acesso_ativo', exists (
      select 1 from public.acessos a
       where a.usuario_id = p.id
         and a.encerrado_em is null
         and a.inicio <= now()
         and a.fim > now()
    )
  )
  from public.perfis p
  where p.email = lower(btrim(p_email));
$$;

-- Acesso de teste para quem está na lista do servidor. Não cria um segundo
-- acesso se já existe um ativo; dois pedidos ao mesmo tempo esperam um pelo outro.
create function public.garantir_acesso_de_teste(p_usuario uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('acesso-de-teste:' || p_usuario::text, 0));
  if exists (
    select 1 from public.acessos
     where usuario_id = p_usuario and encerrado_em is null and fim > now()
  ) then
    return;
  end if;
  insert into public.acessos (usuario_id, origem, fim)
  select p_usuario, 'teste', now() + make_interval(months => c.meses_de_acesso_de_teste)
    from public.configuracao c;
end;
$$;

-- Registra um pedido de código, se ainda couber nos limites.
-- Devolve {permitido, motivo, esperar_segundos}.
create function public.registrar_pedido_de_codigo(
  p_email_hash text,
  p_rede_hash text,
  p_limite_por_email integer,
  p_limite_por_rede integer,
  p_janela_em_minutos integer,
  p_intervalo_em_segundos integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_janela interval := make_interval(mins => p_janela_em_minutos);
  v_ultimo timestamptz;
  v_por_email integer;
  v_primeiro_email timestamptz;
  v_por_rede integer;
  v_primeiro_rede timestamptz;
  v_esperar integer := 0;
begin
  perform pg_advisory_xact_lock(hashtextextended('pedido-de-codigo:' || p_email_hash, 0));

  delete from public.pedidos_de_codigo where criado_em < now() - interval '1 day';

  select max(criado_em), count(*), min(criado_em)
    into v_ultimo, v_por_email, v_primeiro_email
    from public.pedidos_de_codigo
   where email_hash = p_email_hash and criado_em > now() - v_janela;

  select count(*), min(criado_em)
    into v_por_rede, v_primeiro_rede
    from public.pedidos_de_codigo
   where rede_hash = p_rede_hash and criado_em > now() - v_janela;

  if v_ultimo is not null and v_ultimo > now() - make_interval(secs => p_intervalo_em_segundos) then
    return jsonb_build_object(
      'permitido', false,
      'motivo', 'recente',
      'esperar_segundos', greatest(1, ceil(extract(epoch from (v_ultimo + make_interval(secs => p_intervalo_em_segundos) - now())))::integer)
    );
  end if;

  if v_por_email >= p_limite_por_email then
    v_esperar := greatest(v_esperar, ceil(extract(epoch from (v_primeiro_email + v_janela - now())))::integer);
  end if;
  if v_por_rede >= p_limite_por_rede then
    v_esperar := greatest(v_esperar, ceil(extract(epoch from (v_primeiro_rede + v_janela - now())))::integer);
  end if;
  if v_por_email >= p_limite_por_email or v_por_rede >= p_limite_por_rede then
    return jsonb_build_object('permitido', false, 'motivo', 'limite', 'esperar_segundos', greatest(1, v_esperar));
  end if;

  insert into public.pedidos_de_codigo (email_hash, rede_hash) values (p_email_hash, p_rede_hash);
  return jsonb_build_object('permitido', true, 'motivo', null, 'esperar_segundos', 0);
end;
$$;

-- Conta uma tentativa de digitar o código. Só o último código pedido vale,
-- dentro da validade e até o limite de tentativas.
-- Devolve {permitido, motivo}.
create function public.registrar_tentativa_de_codigo(
  p_email_hash text,
  p_limite_de_tentativas integer,
  p_validade_em_minutos integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id bigint;
  v_tentativas smallint;
  v_criado timestamptz;
  v_usado timestamptz;
begin
  select id, tentativas, criado_em, usado_em
    into v_id, v_tentativas, v_criado, v_usado
    from public.pedidos_de_codigo
   where email_hash = p_email_hash
   order by criado_em desc, id desc
   limit 1
   for update;

  if v_id is null or v_usado is not null or v_criado <= now() - make_interval(mins => p_validade_em_minutos) then
    return jsonb_build_object('permitido', false, 'motivo', 'vencido');
  end if;
  if v_tentativas >= p_limite_de_tentativas then
    return jsonb_build_object('permitido', false, 'motivo', 'tentativas');
  end if;

  update public.pedidos_de_codigo set tentativas = tentativas + 1 where id = v_id;
  return jsonb_build_object('permitido', true, 'motivo', null);
end;
$$;

create function public.marcar_codigo_como_usado(p_email_hash text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.pedidos_de_codigo
     set usado_em = now()
   where id = (
     select id from public.pedidos_de_codigo
      where email_hash = p_email_hash and usado_em is null
      order by criado_em desc, id desc
      limit 1
   );
$$;

-- ---------------------------------------------------------------------
-- Quem pode chamar cada função
-- ---------------------------------------------------------------------
revoke all on function public.criar_perfil() from public, anon, authenticated;
revoke all on function public.acompanhar_email_do_perfil() from public, anon, authenticated;

revoke all on function public.registrar_boas_vindas(text, text) from public, anon;
revoke all on function public.atualizar_meu_nome(text) from public, anon;
revoke all on function public.exportar_meus_dados() from public, anon;
grant execute on function public.registrar_boas_vindas(text, text) to authenticated;
grant execute on function public.atualizar_meu_nome(text) to authenticated;
grant execute on function public.exportar_meus_dados() to authenticated;

revoke all on function public.acesso_para_login(text) from public, anon, authenticated;
revoke all on function public.garantir_acesso_de_teste(uuid) from public, anon, authenticated;
revoke all on function public.registrar_pedido_de_codigo(text, text, integer, integer, integer, integer) from public, anon, authenticated;
revoke all on function public.registrar_tentativa_de_codigo(text, integer, integer) from public, anon, authenticated;
revoke all on function public.marcar_codigo_como_usado(text) from public, anon, authenticated;
grant execute on function public.acesso_para_login(text) to service_role;
grant execute on function public.garantir_acesso_de_teste(uuid) to service_role;
grant execute on function public.registrar_pedido_de_codigo(text, text, integer, integer, integer, integer) to service_role;
grant execute on function public.registrar_tentativa_de_codigo(text, integer, integer) to service_role;
grant execute on function public.marcar_codigo_como_usado(text) to service_role;
