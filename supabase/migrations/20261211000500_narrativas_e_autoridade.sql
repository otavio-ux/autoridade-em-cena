-- =====================================================================
-- Autoridade em Cena: banco de narrativas e mapa de autoridade (fase 2)
-- =====================================================================
-- Narrativas (etapa 3): histórias reais da pessoa, na ficha da seção 6.1
-- do Documento-Mestre. A plataforma não inventa acontecimentos: a pessoa
-- escreve; "envolvidos" é sempre privado.
-- Autoridade (etapa 4): as quatro fontes (Conhecimento, Experiência, Visão,
-- Prova), os territórios, o registro das atividades da seção 7 e o plano
-- inicial gerado pela IA (gravado só pelo servidor).

create table public.narrativas (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references public.perfis (id) on delete cascade,
  categoria text not null check (categoria ~ '^NC(0[1-9]|1[0-2])$'),
  titulo text not null check (char_length(titulo) between 1 and 160),
  campos jsonb not null default '{}'::jsonb check (jsonb_typeof(campos) = 'object'),
  situacao text not null default 'rascunho' check (situacao in ('rascunho', 'validado', 'aprovado_para_publicacao')),
  versao integer not null default 1 check (versao >= 1),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create index narrativas_da_pessoa on public.narrativas (usuario_id, atualizado_em desc);

comment on table public.narrativas is 'Banco de narrativas: histórias reais da pessoa, na ficha da seção 6.1 do Documento-Mestre.';

create table public.mapas_de_autoridade (
  usuario_id uuid primary key references public.perfis (id) on delete cascade,
  fontes jsonb not null default '{}'::jsonb check (jsonb_typeof(fontes) = 'object'),
  territorios jsonb not null default '[]'::jsonb check (jsonb_typeof(territorios) = 'array'),
  atividades jsonb not null default '{}'::jsonb check (jsonb_typeof(atividades) = 'object'),
  plano jsonb check (plano is null or jsonb_typeof(plano) = 'object'),
  plano_gerado_em timestamptz,
  plano_versao integer not null default 0 check (plano_versao >= 0),
  atualizado_em timestamptz not null default now()
);

comment on table public.mapas_de_autoridade is 'Mapa de autoridade: as quatro fontes, os territórios, as atividades feitas e o plano inicial.';

alter table public.narrativas enable row level security;
alter table public.mapas_de_autoridade enable row level security;
revoke all on table public.narrativas, public.mapas_de_autoridade from anon, authenticated;
grant select on table public.narrativas, public.mapas_de_autoridade to authenticated;

create policy "a pessoa lê as próprias narrativas" on public.narrativas
  for select to authenticated using (usuario_id = (select auth.uid()));
create policy "a pessoa lê o próprio mapa de autoridade" on public.mapas_de_autoridade
  for select to authenticated using (usuario_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- Narrativas
-- ---------------------------------------------------------------------
create function public.campos_de_texto_validos(p_campos jsonb, p_permitidos text[], p_limite integer)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p_campos) = 'object'
     and not exists (
       select 1 from jsonb_each(p_campos) campo
        where not (campo.key = any (p_permitidos))
           or jsonb_typeof(campo.value) <> 'string'
           or char_length(campo.value #>> '{}') > p_limite
     );
$$;

-- Cria (p_id null) ou atualiza uma narrativa da pessoa; devolve o id. Marca a etapa 3 como iniciada.
create function public.salvar_narrativa(
  p_id uuid,
  p_versao_esperada integer,
  p_categoria text,
  p_titulo text,
  p_campos jsonb,
  p_situacao text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := auth.uid();
  v_id uuid;
  v_titulo text := btrim(regexp_replace(coalesce(p_titulo, ''), '\s+', ' ', 'g'));
begin
  if v_usuario is null then
    raise exception 'sem_sessao' using errcode = '28000';
  end if;
  if not public.tem_acesso_ativo() then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  if p_categoria is null or p_categoria !~ '^NC(0[1-9]|1[0-2])$'
     or char_length(v_titulo) not between 1 and 160
     or p_situacao not in ('rascunho', 'validado', 'aprovado_para_publicacao')
     or p_campos is null
     or not public.campos_de_texto_validos(
       p_campos,
       array['epoca', 'envolvidos', 'fato', 'desafio', 'decisao', 'transformacao', 'evidencia', 'aprendizado',
             'mensagem', 'publico', 'territorio', 'emocao', 'formatos', 'limites'],
       4000
     ) then
    raise exception 'dados_invalidos' using errcode = '22023';
  end if;
  -- Ficha 6.1: história com pessoas identificáveis só vai para publicação com a autorização registrada.
  if p_situacao = 'aprovado_para_publicacao'
     and btrim(coalesce(p_campos ->> 'envolvidos', '')) <> ''
     and btrim(coalesce(p_campos ->> 'limites', '')) = '' then
    raise exception 'autorizacao_pendente' using errcode = '22023';
  end if;
  if (select count(*) from public.narrativas where usuario_id = v_usuario) >= 200 and p_id is null then
    raise exception 'muitos_itens' using errcode = '53400';
  end if;

  if p_id is null then
    insert into public.narrativas (usuario_id, categoria, titulo, campos, situacao)
    values (v_usuario, p_categoria, v_titulo, p_campos, p_situacao)
    returning id into v_id;
  else
    update public.narrativas
       set categoria = p_categoria, titulo = v_titulo, campos = p_campos, situacao = p_situacao,
           versao = versao + 1, atualizado_em = now()
     where id = p_id and usuario_id = v_usuario and versao = p_versao_esperada
    returning id into v_id;
    if v_id is null then
      if exists (select 1 from public.narrativas where id = p_id and usuario_id = v_usuario) then
        raise exception 'conflito_de_versao' using errcode = '40001';
      end if;
      raise exception 'nao_encontrado' using errcode = 'P0002';
    end if;
  end if;

  insert into public.etapas_da_configuracao (usuario_id, etapa) values (v_usuario, 3)
  on conflict (usuario_id, etapa) do nothing;
  return v_id;
end;
$$;

create function public.excluir_narrativa(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.narrativas where id = p_id and usuario_id = (select auth.uid());
  if not found then
    raise exception 'nao_encontrado' using errcode = 'P0002';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Mapa de autoridade
-- ---------------------------------------------------------------------

-- Fontes: {"conhecimento": [{"texto", "demonstravel", "fonteEPublico"}], "experiencia": [...], "visao": [...], "prova": [...]}
-- Territórios: lista de até 6 textos. Marca a etapa 4 como iniciada.
create function public.salvar_mapa_de_autoridade(p_fontes jsonb, p_territorios jsonb)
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
  if p_fontes is null or jsonb_typeof(p_fontes) <> 'object'
     or exists (select 1 from jsonb_object_keys(p_fontes) chave where chave not in ('conhecimento', 'experiencia', 'visao', 'prova'))
     or exists (
       select 1 from jsonb_each(p_fontes) fonte
        where jsonb_typeof(fonte.value) <> 'array' or jsonb_array_length(fonte.value) > 10
           or exists (
             select 1 from jsonb_array_elements(fonte.value) entrada
              where jsonb_typeof(entrada) <> 'object'
                 or jsonb_typeof(entrada -> 'texto') <> 'string'
                 or char_length(entrada ->> 'texto') not between 1 and 500
                 or jsonb_typeof(entrada -> 'demonstravel') <> 'boolean'
                 or jsonb_typeof(entrada -> 'fonteEPublico') <> 'string'
                 or char_length(entrada ->> 'fonteEPublico') > 300
                 or (select count(*) from jsonb_object_keys(entrada)) <> 3
           )
     )
     or p_territorios is null or jsonb_typeof(p_territorios) <> 'array' or jsonb_array_length(p_territorios) > 6
     or exists (
       select 1 from jsonb_array_elements(p_territorios) territorio
        where jsonb_typeof(territorio) <> 'string' or char_length(territorio #>> '{}') not between 1 and 160
     ) then
    raise exception 'dados_invalidos' using errcode = '22023';
  end if;

  insert into public.mapas_de_autoridade (usuario_id, fontes, territorios)
  values (v_usuario, p_fontes, p_territorios)
  on conflict (usuario_id) do update set fontes = excluded.fontes, territorios = excluded.territorios, atualizado_em = now();

  insert into public.etapas_da_configuracao (usuario_id, etapa) values (v_usuario, 4)
  on conflict (usuario_id, etapa) do nothing;
end;
$$;

-- Registro de uma atividade da seção 7 (AT01 a AT10): feita ou não, e o que a pessoa registrou.
create function public.registrar_atividade_de_autoridade(p_codigo text, p_feita boolean, p_registro text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := auth.uid();
  v_registro text := btrim(coalesce(p_registro, ''));
  v_valor jsonb;
begin
  if v_usuario is null then
    raise exception 'sem_sessao' using errcode = '28000';
  end if;
  if not public.tem_acesso_ativo() then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  if p_codigo is null or p_codigo !~ '^AT(0[1-9]|10)$' or char_length(v_registro) > 2000 or p_feita is null then
    raise exception 'dados_invalidos' using errcode = '22023';
  end if;
  v_valor := jsonb_build_object('feita', p_feita, 'registro', v_registro, 'em', now());

  insert into public.mapas_de_autoridade (usuario_id, atividades) values (v_usuario, jsonb_build_object(p_codigo, v_valor))
  on conflict (usuario_id) do update
    set atividades = jsonb_set(public.mapas_de_autoridade.atividades, array[p_codigo], v_valor, true), atualizado_em = now();

  insert into public.etapas_da_configuracao (usuario_id, etapa) values (v_usuario, 4)
  on conflict (usuario_id, etapa) do nothing;
end;
$$;

-- Conclui as etapas 3 e 4 quando o mínimo está feito:
-- etapa 3, pelo menos 3 narrativas; etapa 4, uma entrada em cada fonte e pelo menos 3 territórios.
create function public.concluir_etapa(p_etapa smallint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := auth.uid();
  v_mapa public.mapas_de_autoridade%rowtype;
begin
  if v_usuario is null then
    raise exception 'sem_sessao' using errcode = '28000';
  end if;
  if not public.tem_acesso_ativo() then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  if p_etapa = 3 then
    if (select count(*) from public.narrativas where usuario_id = v_usuario) < 3 then
      raise exception 'etapa_incompleta' using errcode = '22023';
    end if;
  elsif p_etapa = 4 then
    select * into v_mapa from public.mapas_de_autoridade where usuario_id = v_usuario;
    if v_mapa.usuario_id is null
       or jsonb_array_length(v_mapa.territorios) < 3
       or exists (
         select 1 from unnest(array['conhecimento', 'experiencia', 'visao', 'prova']) fonte
          where coalesce(jsonb_array_length(v_mapa.fontes -> fonte), 0) = 0
       ) then
      raise exception 'etapa_incompleta' using errcode = '22023';
    end if;
  else
    raise exception 'dados_invalidos' using errcode = '22023';
  end if;

  insert into public.etapas_da_configuracao (usuario_id, etapa, concluida_em) values (v_usuario, p_etapa, now())
  on conflict (usuario_id, etapa) do update
    set concluida_em = coalesce(public.etapas_da_configuracao.concluida_em, excluded.concluida_em);
end;
$$;

-- Servidor: grava o plano inicial de autoridade gerado pela IA (substitui o anterior).
create function public.salvar_plano_de_autoridade(p_usuario uuid, p_plano jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_versao integer;
begin
  if p_plano is null or jsonb_typeof(p_plano) <> 'object' or pg_column_size(p_plano) > 60000 then
    raise exception 'dados_invalidos' using errcode = '22023';
  end if;
  insert into public.mapas_de_autoridade (usuario_id, plano, plano_gerado_em, plano_versao) values (p_usuario, p_plano, now(), 1)
  on conflict (usuario_id) do update
    set plano = excluded.plano, plano_gerado_em = now(), plano_versao = public.mapas_de_autoridade.plano_versao + 1, atualizado_em = now()
  returning plano_versao into v_versao;
  return v_versao;
end;
$$;

-- A pessoa edita o próprio plano (textos e ações feitas). O formato é conferido pelo servidor.
create function public.editar_plano_de_autoridade(p_versao_esperada integer, p_plano jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := auth.uid();
  v_versao integer;
begin
  if v_usuario is null then
    raise exception 'sem_sessao' using errcode = '28000';
  end if;
  if not public.tem_acesso_ativo() then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  if p_plano is null or jsonb_typeof(p_plano) <> 'object' or pg_column_size(p_plano) > 60000 then
    raise exception 'dados_invalidos' using errcode = '22023';
  end if;
  update public.mapas_de_autoridade
     set plano = p_plano, plano_versao = plano_versao + 1, atualizado_em = now()
   where usuario_id = v_usuario and plano is not null and plano_versao = p_versao_esperada
  returning plano_versao into v_versao;
  if v_versao is null then
    if exists (select 1 from public.mapas_de_autoridade where usuario_id = v_usuario and plano is not null) then
      raise exception 'conflito_de_versao' using errcode = '40001';
    end if;
    raise exception 'nao_encontrado' using errcode = 'P0002';
  end if;
  return v_versao;
end;
$$;

revoke all on function public.campos_de_texto_validos(jsonb, text[], integer) from public, anon;
grant execute on function public.campos_de_texto_validos(jsonb, text[], integer) to authenticated, service_role;

revoke all on function public.salvar_narrativa(uuid, integer, text, text, jsonb, text) from public, anon;
revoke all on function public.excluir_narrativa(uuid) from public, anon;
revoke all on function public.salvar_mapa_de_autoridade(jsonb, jsonb) from public, anon;
revoke all on function public.registrar_atividade_de_autoridade(text, boolean, text) from public, anon;
revoke all on function public.concluir_etapa(smallint) from public, anon;
revoke all on function public.editar_plano_de_autoridade(integer, jsonb) from public, anon;
grant execute on function public.editar_plano_de_autoridade(integer, jsonb) to authenticated;
grant execute on function public.salvar_narrativa(uuid, integer, text, text, jsonb, text) to authenticated;
grant execute on function public.excluir_narrativa(uuid) to authenticated;
grant execute on function public.salvar_mapa_de_autoridade(jsonb, jsonb) to authenticated;
grant execute on function public.registrar_atividade_de_autoridade(text, boolean, text) to authenticated;
grant execute on function public.concluir_etapa(smallint) to authenticated;

revoke all on function public.salvar_plano_de_autoridade(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.salvar_plano_de_autoridade(uuid, jsonb) to service_role;

-- A cópia dos dados (LGPD) passa a incluir narrativas e o mapa de autoridade.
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
    'narrativas', coalesce((
      select jsonb_agg(to_jsonb(n) order by n.criado_em)
        from public.narrativas n where n.usuario_id = (select auth.uid())
    ), '[]'::jsonb),
    'mapa_de_autoridade', (
      select to_jsonb(m) from public.mapas_de_autoridade m where m.usuario_id = (select auth.uid())
    ),
    'uso_de_ia', coalesce((
      select jsonb_agg(to_jsonb(g) order by g.iniciada_em)
        from public.geracoes_de_ia g where g.usuario_id = (select auth.uid())
    ), '[]'::jsonb)
  );
$$;
