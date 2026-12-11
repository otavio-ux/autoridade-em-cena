-- =====================================================================
-- Autoridade em Cena: uso da IA com limites e registro de custo (fase 2)
-- =====================================================================
-- Nada de chat ilimitado: cada etapa dos Primeiros passos tem um número de
-- gerações por pessoa (falhas não contam), e a plataforma tem um orçamento
-- mensal. Toda geração fica registrada com tokens, custo estimado e
-- resultado. Só o servidor (chave secreta) reserva, finaliza e grava o que
-- a IA gerou; a pessoa só lê o próprio uso.

alter table public.configuracao
  add column geracoes_por_etapa integer not null default 3 check (geracoes_por_etapa between 0 and 50),
  add column orcamento_mensal_de_ia_usd numeric(10, 2) not null default 30 check (orcamento_mensal_de_ia_usd >= 0);

comment on column public.configuracao.geracoes_por_etapa is 'Gerações com IA por pessoa em cada etapa (falhas não contam).';
comment on column public.configuracao.orcamento_mensal_de_ia_usd is 'Teto de custo estimado de IA por mês, somando todas as pessoas.';

create table public.geracoes_de_ia (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references public.perfis (id) on delete cascade,
  tarefa text not null check (tarefa in ('interpretacao_do_diagnostico', 'dna', 'plano_de_autoridade')),
  etapa smallint not null check (etapa between 1 and 6),
  situacao text not null default 'em_andamento' check (situacao in ('em_andamento', 'concluida', 'falhou')),
  modelo text check (modelo is null or char_length(modelo) <= 80),
  tokens_de_entrada integer not null default 0 check (tokens_de_entrada >= 0),
  tokens_de_saida integer not null default 0 check (tokens_de_saida >= 0),
  tokens_de_cache_escrita integer not null default 0 check (tokens_de_cache_escrita >= 0),
  tokens_de_cache_leitura integer not null default 0 check (tokens_de_cache_leitura >= 0),
  custo_usd numeric(12, 6) check (custo_usd is null or custo_usd >= 0),
  chamadas smallint not null default 0 check (chamadas >= 0),
  erro text check (erro is null or erro ~ '^[a-z_]{1,40}$'),
  iniciada_em timestamptz not null default now(),
  concluida_em timestamptz
);

-- Uma geração em andamento por pessoa e tarefa.
create unique index geracao_em_andamento on public.geracoes_de_ia (usuario_id, tarefa) where situacao = 'em_andamento';
create index geracoes_por_data on public.geracoes_de_ia (iniciada_em);
create index geracoes_da_pessoa on public.geracoes_de_ia (usuario_id, etapa);

comment on table public.geracoes_de_ia is 'Cada geração com IA: tarefa, resultado, tokens e custo estimado.';

alter table public.geracoes_de_ia enable row level security;
revoke all on table public.geracoes_de_ia from anon, authenticated;
grant select on table public.geracoes_de_ia to authenticated;

create policy "a pessoa lê o próprio uso da IA" on public.geracoes_de_ia
  for select to authenticated using (usuario_id = (select auth.uid()));

-- Leitura do diagnóstico feita pela IA (gravada só pelo servidor).
alter table public.diagnosticos
  add column interpretacao jsonb check (interpretacao is null or jsonb_typeof(interpretacao) = 'object'),
  add column interpretacao_gerada_em timestamptz;

-- ---------------------------------------------------------------------
-- Funções do servidor (chave secreta)
-- ---------------------------------------------------------------------

-- Reserva uma geração: confere acesso, limite da etapa, orçamento do mês e
-- se já há outra igual em andamento (uma parada há mais de 10 minutos é
-- dada como abandonada).
create function public.reservar_geracao(p_usuario uuid, p_tarefa text, p_etapa smallint)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limite integer;
  v_orcamento numeric;
  v_usadas integer;
  v_gasto numeric;
  v_id uuid;
begin
  if not exists (
    select 1 from public.acessos
     where usuario_id = p_usuario and encerrado_em is null and inicio <= now() and fim > now()
  ) then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;

  select geracoes_por_etapa, orcamento_mensal_de_ia_usd into v_limite, v_orcamento from public.configuracao limit 1;

  update public.geracoes_de_ia
     set situacao = 'falhou', erro = 'abandonada', concluida_em = now()
   where usuario_id = p_usuario and tarefa = p_tarefa and situacao = 'em_andamento'
     and iniciada_em < now() - interval '10 minutes';

  if exists (
    select 1 from public.geracoes_de_ia where usuario_id = p_usuario and tarefa = p_tarefa and situacao = 'em_andamento'
  ) then
    raise exception 'em_andamento' using errcode = '55P03';
  end if;

  select count(*) into v_usadas from public.geracoes_de_ia
   where usuario_id = p_usuario and etapa = p_etapa and situacao = 'concluida';
  if v_usadas >= coalesce(v_limite, 3) then
    raise exception 'limite_atingido' using errcode = '53400';
  end if;

  select coalesce(sum(custo_usd), 0) into v_gasto from public.geracoes_de_ia
   where iniciada_em >= date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
  if v_gasto >= coalesce(v_orcamento, 0) then
    raise exception 'orcamento_esgotado' using errcode = '53400';
  end if;

  insert into public.geracoes_de_ia (usuario_id, tarefa, etapa) values (p_usuario, p_tarefa, p_etapa)
  returning id into v_id;
  return v_id;
exception
  when unique_violation then
    raise exception 'em_andamento' using errcode = '55P03';
end;
$$;

-- Registra o resultado de uma geração reservada (uma vez só).
create function public.finalizar_geracao(
  p_id uuid,
  p_situacao text,
  p_modelo text,
  p_uso jsonb,
  p_custo_usd numeric,
  p_chamadas integer,
  p_erro text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_situacao not in ('concluida', 'falhou') then
    raise exception 'situacao_invalida' using errcode = '22023';
  end if;
  update public.geracoes_de_ia
     set situacao = p_situacao,
         modelo = left(p_modelo, 80),
         tokens_de_entrada = greatest(0, coalesce((p_uso ->> 'entrada')::integer, 0)),
         tokens_de_saida = greatest(0, coalesce((p_uso ->> 'saida')::integer, 0)),
         tokens_de_cache_escrita = greatest(0, coalesce((p_uso ->> 'cacheEscrita')::integer, 0)),
         tokens_de_cache_leitura = greatest(0, coalesce((p_uso ->> 'cacheLeitura')::integer, 0)),
         custo_usd = p_custo_usd,
         chamadas = greatest(0, least(coalesce(p_chamadas, 0), 32000)),
         erro = case when p_erro ~ '^[a-z_]{1,40}$' then p_erro else null end,
         concluida_em = now()
   where id = p_id and situacao = 'em_andamento';
  if not found then
    raise exception 'nao_encontrado' using errcode = 'P0002';
  end if;
end;
$$;

-- Grava a leitura da IA no diagnóstico concluído da pessoa.
create function public.salvar_interpretacao_do_diagnostico(p_usuario uuid, p_id uuid, p_interpretacao jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_interpretacao is null or jsonb_typeof(p_interpretacao) <> 'object' or pg_column_size(p_interpretacao) > 60000 then
    raise exception 'dados_invalidos' using errcode = '22023';
  end if;
  update public.diagnosticos
     set interpretacao = p_interpretacao, interpretacao_gerada_em = now(), atualizado_em = now()
   where id = p_id and usuario_id = p_usuario and concluido_em is not null;
  if not found then
    raise exception 'nao_encontrado' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.reservar_geracao(uuid, text, smallint) from public, anon, authenticated;
revoke all on function public.finalizar_geracao(uuid, text, text, jsonb, numeric, integer, text) from public, anon, authenticated;
revoke all on function public.salvar_interpretacao_do_diagnostico(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.reservar_geracao(uuid, text, smallint) to service_role;
grant execute on function public.finalizar_geracao(uuid, text, text, jsonb, numeric, integer, text) to service_role;
grant execute on function public.salvar_interpretacao_do_diagnostico(uuid, uuid, jsonb) to service_role;

-- ---------------------------------------------------------------------
-- Leituras
-- ---------------------------------------------------------------------

-- Gerações usadas pela pessoa numa etapa e o limite.
create function public.minhas_geracoes(p_etapa smallint)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'usadas', (select count(*) from public.geracoes_de_ia
                where usuario_id = (select auth.uid()) and etapa = p_etapa and situacao = 'concluida'),
    'limite', (select geracoes_por_etapa from public.configuracao limit 1)
  );
$$;

-- Uso da IA no mês, para a equipe acompanhar no painel.
create function public.uso_de_ia_do_mes()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_inicio timestamptz := date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
begin
  if not public.eh_da_equipe() then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  return (
    select jsonb_build_object(
      'concluidas', count(*) filter (where situacao = 'concluida'),
      'falhas', count(*) filter (where situacao = 'falhou'),
      'pessoas', count(distinct usuario_id),
      'custo_usd', coalesce(sum(custo_usd), 0),
      'orcamento_usd', (select orcamento_mensal_de_ia_usd from public.configuracao limit 1),
      'limite_por_etapa', (select geracoes_por_etapa from public.configuracao limit 1)
    )
    from public.geracoes_de_ia
    where iniciada_em >= v_inicio
  );
end;
$$;

revoke all on function public.minhas_geracoes(smallint) from public, anon;
revoke all on function public.uso_de_ia_do_mes() from public, anon;
grant execute on function public.minhas_geracoes(smallint) to authenticated;
grant execute on function public.uso_de_ia_do_mes() to authenticated;
