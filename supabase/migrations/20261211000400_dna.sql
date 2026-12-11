-- =====================================================================
-- Autoridade em Cena: DNA de Comunicação (fase 2)
-- =====================================================================
-- O questionário de identidade (salvo resposta a resposta) alimenta a IA,
-- que propõe o DNA com 17 itens. A pessoa edita, aprova e pode voltar a
-- versões anteriores: cada geração e cada edição vira uma versão. Só o DNA
-- aprovado pela pessoa vale como referência para o resto da plataforma.

create table public.questionarios_de_identidade (
  usuario_id uuid primary key references public.perfis (id) on delete cascade,
  respostas jsonb not null default '{}'::jsonb check (jsonb_typeof(respostas) = 'object'),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

comment on table public.questionarios_de_identidade is 'Respostas do questionário de identidade (ID01 a ID18).';

create table public.versoes_do_dna (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references public.perfis (id) on delete cascade,
  versao integer not null check (versao >= 1),
  origem text not null check (origem in ('ia', 'edicao', 'restauracao')),
  conteudo jsonb not null check (jsonb_typeof(conteudo) = 'object'),
  situacao text not null default 'rascunho' check (situacao in ('rascunho', 'aprovado', 'substituido')),
  modelo text,
  criado_em timestamptz not null default now(),
  aprovado_em timestamptz,
  unique (usuario_id, versao),
  check ((situacao = 'aprovado') = (aprovado_em is not null) or situacao = 'substituido')
);

create index versoes_do_dna_da_pessoa on public.versoes_do_dna (usuario_id, versao desc);
-- Um DNA aprovado por vez.
create unique index dna_aprovado on public.versoes_do_dna (usuario_id) where situacao = 'aprovado';

comment on table public.versoes_do_dna is 'Versões do DNA de Comunicação: geradas pela IA, editadas ou restauradas; uma aprovada por vez.';

alter table public.questionarios_de_identidade enable row level security;
alter table public.versoes_do_dna enable row level security;
revoke all on table public.questionarios_de_identidade, public.versoes_do_dna from anon, authenticated;
grant select on table public.questionarios_de_identidade, public.versoes_do_dna to authenticated;

create policy "a pessoa lê o próprio questionário" on public.questionarios_de_identidade
  for select to authenticated using (usuario_id = (select auth.uid()));
create policy "a pessoa lê o próprio DNA" on public.versoes_do_dna
  for select to authenticated using (usuario_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- Funções da própria pessoa
-- ---------------------------------------------------------------------

-- Uma resposta do questionário: {"texto": "..."} ou {"naoSeiAinda": true}; null apaga. Marca a etapa 2 como iniciada.
create function public.salvar_resposta_de_identidade(p_codigo text, p_valor jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := auth.uid();
begin
  if v_usuario is null then
    raise exception 'sem_sessao' using errcode = '28000';
  end if;
  if not public.tem_acesso_ativo() then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  if p_codigo is null or p_codigo !~ '^ID(0[1-9]|1[0-8])$' then
    raise exception 'codigo_invalido' using errcode = '22023';
  end if;
  if p_valor is not null and jsonb_typeof(p_valor) <> 'null' and not (
       (jsonb_typeof(p_valor) = 'object'
        and (select count(*) from jsonb_object_keys(p_valor)) = 1
        and ((p_valor ? 'texto' and jsonb_typeof(p_valor -> 'texto') = 'string'
              and char_length(p_valor ->> 'texto') between 1 and 4000)
             or p_valor = '{"naoSeiAinda": true}'::jsonb))
     ) then
    raise exception 'resposta_invalida' using errcode = '22023';
  end if;

  insert into public.questionarios_de_identidade (usuario_id, respostas)
  values (v_usuario, case when p_valor is null or jsonb_typeof(p_valor) = 'null' then '{}'::jsonb else jsonb_build_object(p_codigo, p_valor) end)
  on conflict (usuario_id) do update
    set respostas = case
                      when p_valor is null or jsonb_typeof(p_valor) = 'null' then public.questionarios_de_identidade.respostas - p_codigo
                      else jsonb_set(public.questionarios_de_identidade.respostas, array[p_codigo], p_valor, true)
                    end,
        atualizado_em = now();

  insert into public.etapas_da_configuracao (usuario_id, etapa) values (v_usuario, 2)
  on conflict (usuario_id, etapa) do nothing;
end;
$$;

-- Edição feita pela pessoa: vira uma versão nova, em rascunho, a partir da versão que ela estava vendo.
create function public.salvar_dna_editado(p_versao_base integer, p_conteudo jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := auth.uid();
  v_ultima integer;
begin
  if v_usuario is null then
    raise exception 'sem_sessao' using errcode = '28000';
  end if;
  if not public.tem_acesso_ativo() then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  if p_conteudo is null or jsonb_typeof(p_conteudo) <> 'object' or pg_column_size(p_conteudo) > 60000 then
    raise exception 'dados_invalidos' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('dna:' || v_usuario::text, 0));
  select max(versao) into v_ultima from public.versoes_do_dna where usuario_id = v_usuario;
  if v_ultima is null then
    raise exception 'nao_encontrado' using errcode = 'P0002';
  end if;
  if v_ultima <> p_versao_base then
    raise exception 'conflito_de_versao' using errcode = '40001';
  end if;
  insert into public.versoes_do_dna (usuario_id, versao, origem, conteudo)
  values (v_usuario, v_ultima + 1, 'edicao', p_conteudo);
  return v_ultima + 1;
end;
$$;

-- Aprova uma versão: ela vira o DNA ativo (a anterior aprovada fica substituída) e a etapa 2 é concluída.
create function public.aprovar_dna(p_versao integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := auth.uid();
begin
  if v_usuario is null then
    raise exception 'sem_sessao' using errcode = '28000';
  end if;
  if not public.tem_acesso_ativo() then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  if not exists (select 1 from public.versoes_do_dna where usuario_id = v_usuario and versao = p_versao) then
    raise exception 'nao_encontrado' using errcode = 'P0002';
  end if;
  update public.versoes_do_dna
     set situacao = 'substituido', aprovado_em = null
   where usuario_id = v_usuario and situacao = 'aprovado' and versao <> p_versao;
  update public.versoes_do_dna
     set situacao = 'aprovado', aprovado_em = now()
   where usuario_id = v_usuario and versao = p_versao;

  insert into public.etapas_da_configuracao (usuario_id, etapa, concluida_em) values (v_usuario, 2, now())
  on conflict (usuario_id, etapa) do update
    set concluida_em = coalesce(public.etapas_da_configuracao.concluida_em, excluded.concluida_em);
end;
$$;

-- Restaura uma versão anterior como versão nova, em rascunho.
create function public.restaurar_versao_do_dna(p_versao_base integer, p_versao_antiga integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := auth.uid();
  v_ultima integer;
  v_conteudo jsonb;
begin
  if v_usuario is null then
    raise exception 'sem_sessao' using errcode = '28000';
  end if;
  if not public.tem_acesso_ativo() then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('dna:' || v_usuario::text, 0));
  select max(versao) into v_ultima from public.versoes_do_dna where usuario_id = v_usuario;
  if v_ultima is null or v_ultima <> p_versao_base then
    raise exception 'conflito_de_versao' using errcode = '40001';
  end if;
  select conteudo into v_conteudo from public.versoes_do_dna where usuario_id = v_usuario and versao = p_versao_antiga;
  if v_conteudo is null then
    raise exception 'versao_nao_encontrada' using errcode = 'P0002';
  end if;
  insert into public.versoes_do_dna (usuario_id, versao, origem, conteudo)
  values (v_usuario, v_ultima + 1, 'restauracao', v_conteudo);
  return v_ultima + 1;
end;
$$;

-- ---------------------------------------------------------------------
-- Função do servidor: grava o DNA gerado pela IA como versão nova.
-- ---------------------------------------------------------------------
create function public.salvar_dna_gerado(p_usuario uuid, p_conteudo jsonb, p_modelo text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ultima integer;
begin
  if p_conteudo is null or jsonb_typeof(p_conteudo) <> 'object' or pg_column_size(p_conteudo) > 60000 then
    raise exception 'dados_invalidos' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('dna:' || p_usuario::text, 0));
  select coalesce(max(versao), 0) into v_ultima from public.versoes_do_dna where usuario_id = p_usuario;
  insert into public.versoes_do_dna (usuario_id, versao, origem, conteudo, modelo)
  values (p_usuario, v_ultima + 1, 'ia', p_conteudo, left(p_modelo, 80));
  return v_ultima + 1;
end;
$$;

revoke all on function public.salvar_resposta_de_identidade(text, jsonb) from public, anon;
revoke all on function public.salvar_dna_editado(integer, jsonb) from public, anon;
revoke all on function public.aprovar_dna(integer) from public, anon;
revoke all on function public.restaurar_versao_do_dna(integer, integer) from public, anon;
grant execute on function public.salvar_resposta_de_identidade(text, jsonb) to authenticated;
grant execute on function public.salvar_dna_editado(integer, jsonb) to authenticated;
grant execute on function public.aprovar_dna(integer) to authenticated;
grant execute on function public.restaurar_versao_do_dna(integer, integer) to authenticated;

revoke all on function public.salvar_dna_gerado(uuid, jsonb, text) from public, anon, authenticated;
grant execute on function public.salvar_dna_gerado(uuid, jsonb, text) to service_role;

-- A cópia dos dados (LGPD) passa a incluir o questionário de identidade e o DNA.
create or replace function public.exportar_meus_dados()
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
    ), '[]'::jsonb),
    'diagnosticos', coalesce((
      select jsonb_agg(to_jsonb(d) order by d.iniciado_em)
        from public.diagnosticos d where d.usuario_id = (select auth.uid())
    ), '[]'::jsonb),
    'questionario_de_identidade', (
      select to_jsonb(q) from public.questionarios_de_identidade q where q.usuario_id = (select auth.uid())
    ),
    'dna', coalesce((
      select jsonb_agg(to_jsonb(v) order by v.versao)
        from public.versoes_do_dna v where v.usuario_id = (select auth.uid())
    ), '[]'::jsonb),
    'uso_de_ia', coalesce((
      select jsonb_agg(to_jsonb(g) order by g.iniciada_em)
        from public.geracoes_de_ia g where g.usuario_id = (select auth.uid())
    ), '[]'::jsonb)
  );
$$;
