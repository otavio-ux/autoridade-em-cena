-- =====================================================================
-- Autoridade em Cena: diagnóstico de comunicação (fase 2)
-- =====================================================================
-- Cada aplicação do diagnóstico guarda as respostas (salvas uma a uma,
-- para retomar depois), as versões do conteúdo usado (para comparar
-- reaplicações com o mesmo conjunto de itens) e, ao concluir, o resultado
-- calculado pelo servidor com as regras do Documento-Mestre.
-- A pessoa lê só os próprios diagnósticos; toda escrita passa pelas funções.

create function public.tem_acesso_ativo()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.acessos
     where usuario_id = (select auth.uid())
       and encerrado_em is null
       and inicio <= now()
       and fim > now()
  );
$$;

create table public.diagnosticos (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references public.perfis (id) on delete cascade,
  -- Versão de cada item de conteúdo usado (chave → versão), para reaplicar e comparar com cuidado.
  conteudo_usado jsonb not null default '{}'::jsonb check (jsonb_typeof(conteudo_usado) = 'object'),
  respostas jsonb not null default '{}'::jsonb check (jsonb_typeof(respostas) = 'object'),
  resultado jsonb check (resultado is null or jsonb_typeof(resultado) = 'object'),
  -- Ajuste manual do plano de ação (1 ou 2 dimensões), quando a pessoa troca a prioridade.
  prioridades_escolhidas text[] check (
    prioridades_escolhidas is null
    or (cardinality(prioridades_escolhidas) between 1 and 2
        and prioridades_escolhidas <@ array['Identidade', 'Narrativa', 'Performance', 'Influência', 'Autoridade'])
  ),
  iniciado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  concluido_em timestamptz,
  check ((concluido_em is null) = (resultado is null))
);

-- Um diagnóstico em andamento por pessoa.
create unique index diagnostico_em_andamento on public.diagnosticos (usuario_id) where concluido_em is null;
create index diagnosticos_da_pessoa on public.diagnosticos (usuario_id, iniciado_em desc);

comment on table public.diagnosticos is
  'Aplicações do diagnóstico de comunicação: respostas, conteúdo usado e resultado do Índice.';

alter table public.diagnosticos enable row level security;
revoke all on table public.diagnosticos from anon, authenticated;
grant select on table public.diagnosticos to authenticated;

create policy "a pessoa lê os próprios diagnósticos" on public.diagnosticos
  for select to authenticated using (usuario_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- Funções da própria pessoa
-- ---------------------------------------------------------------------

-- Começa um diagnóstico (ou devolve o que está em andamento) e marca a etapa 1 como iniciada.
-- Numa reaplicação, as respostas de contexto (D01 a D17) da aplicação anterior vêm preenchidas,
-- para a pessoa só revisar; os 25 itens pontuáveis começam vazios.
create function public.iniciar_diagnostico(p_conteudo_usado jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := auth.uid();
  v_id uuid;
  v_contexto jsonb;
begin
  if v_usuario is null then
    raise exception 'sem_sessao' using errcode = '28000';
  end if;
  if not public.tem_acesso_ativo() then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  if p_conteudo_usado is null or jsonb_typeof(p_conteudo_usado) <> 'object' or pg_column_size(p_conteudo_usado) > 20000 then
    raise exception 'dados_invalidos' using errcode = '22023';
  end if;

  select id into v_id from public.diagnosticos where usuario_id = v_usuario and concluido_em is null;
  if v_id is null then
    select coalesce(jsonb_object_agg(resposta.key, resposta.value), '{}'::jsonb)
      into v_contexto
      from jsonb_each((
        select respostas from public.diagnosticos
         where usuario_id = v_usuario and concluido_em is not null
         order by concluido_em desc
         limit 1
      )) resposta
     where resposta.key ~ '^D(0[1-9]|1[0-7])$';
    insert into public.diagnosticos (usuario_id, conteudo_usado, respostas)
    values (v_usuario, p_conteudo_usado, coalesce(v_contexto, '{}'::jsonb))
    on conflict (usuario_id) where concluido_em is null do nothing
    returning id into v_id;
    if v_id is null then
      select id into v_id from public.diagnosticos where usuario_id = v_usuario and concluido_em is null;
    end if;
  end if;

  insert into public.etapas_da_configuracao (usuario_id, etapa) values (v_usuario, 1)
  on conflict (usuario_id, etapa) do nothing;
  return v_id;
end;
$$;

-- Salva (ou apaga, com null) uma resposta do diagnóstico em andamento.
create function public.salvar_resposta_do_diagnostico(p_id uuid, p_codigo text, p_valor jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := auth.uid();
  v_tipo text := jsonb_typeof(p_valor);
begin
  if v_usuario is null then
    raise exception 'sem_sessao' using errcode = '28000';
  end if;
  if not public.tem_acesso_ativo() then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  if p_codigo is null or p_codigo !~ '^(D(0[1-9]|1[0-7])|[INPFA][1-5])$' then
    raise exception 'codigo_invalido' using errcode = '22023';
  end if;

  if p_valor is not null and v_tipo <> 'null' then
    if p_codigo ~ '^[INPFA]' then
      -- Itens pontuáveis: 1 a 5, ou "na" (ainda não tive oportunidade / não se aplica).
      if not (p_valor = '"na"'::jsonb or (v_tipo = 'number' and p_valor::text in ('1', '2', '3', '4', '5'))) then
        raise exception 'resposta_invalida' using errcode = '22023';
      end if;
    elsif v_tipo = 'string' then
      if char_length(p_valor #>> '{}') not between 1 and 3000 then
        raise exception 'resposta_invalida' using errcode = '22023';
      end if;
    elsif v_tipo = 'array' then
      if jsonb_array_length(p_valor) not between 1 and 20
         or exists (
           select 1 from jsonb_array_elements(p_valor) elemento
            where jsonb_typeof(elemento) <> 'string' or char_length(elemento #>> '{}') not between 1 and 200
         ) then
        raise exception 'resposta_invalida' using errcode = '22023';
      end if;
    else
      raise exception 'resposta_invalida' using errcode = '22023';
    end if;
  end if;

  update public.diagnosticos
     set respostas = case
                       when p_valor is null or v_tipo = 'null' then respostas - p_codigo
                       else jsonb_set(respostas, array[p_codigo], p_valor, true)
                     end,
         atualizado_em = now()
   where id = p_id and usuario_id = v_usuario and concluido_em is null;
  if not found then
    raise exception 'nao_encontrado' using errcode = 'P0002';
  end if;
end;
$$;

-- Conclui o diagnóstico com o resultado calculado pelo servidor e marca a etapa 1 como concluída.
create function public.concluir_diagnostico(p_id uuid, p_resultado jsonb)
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
  if p_resultado is null or jsonb_typeof(p_resultado) <> 'object' or pg_column_size(p_resultado) > 20000 then
    raise exception 'dados_invalidos' using errcode = '22023';
  end if;

  update public.diagnosticos
     set resultado = p_resultado, concluido_em = now(), atualizado_em = now()
   where id = p_id and usuario_id = v_usuario and concluido_em is null;
  if not found then
    raise exception 'nao_encontrado' using errcode = 'P0002';
  end if;

  insert into public.etapas_da_configuracao (usuario_id, etapa, concluida_em) values (v_usuario, 1, now())
  on conflict (usuario_id, etapa) do update
    set concluida_em = coalesce(public.etapas_da_configuracao.concluida_em, excluded.concluida_em);
end;
$$;

-- Ajuste manual do plano de ação (ou volta ao plano automático, com null).
create function public.escolher_prioridades_do_diagnostico(p_id uuid, p_prioridades text[])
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
  if p_prioridades is not null and (
       cardinality(p_prioridades) not between 1 and 2
       or not (p_prioridades <@ array['Identidade', 'Narrativa', 'Performance', 'Influência', 'Autoridade'])
       or cardinality(p_prioridades) <> (select count(distinct item) from unnest(p_prioridades) item)
     ) then
    raise exception 'prioridades_invalidas' using errcode = '22023';
  end if;
  update public.diagnosticos
     set prioridades_escolhidas = p_prioridades, atualizado_em = now()
   where id = p_id and usuario_id = v_usuario and concluido_em is not null;
  if not found then
    raise exception 'nao_encontrado' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.tem_acesso_ativo() from public, anon;
grant execute on function public.tem_acesso_ativo() to authenticated;

revoke all on function public.iniciar_diagnostico(jsonb) from public, anon;
revoke all on function public.salvar_resposta_do_diagnostico(uuid, text, jsonb) from public, anon;
revoke all on function public.concluir_diagnostico(uuid, jsonb) from public, anon;
revoke all on function public.escolher_prioridades_do_diagnostico(uuid, text[]) from public, anon;
grant execute on function public.iniciar_diagnostico(jsonb) to authenticated;
grant execute on function public.salvar_resposta_do_diagnostico(uuid, text, jsonb) to authenticated;
grant execute on function public.concluir_diagnostico(uuid, jsonb) to authenticated;
grant execute on function public.escolher_prioridades_do_diagnostico(uuid, text[]) to authenticated;

-- A cópia dos dados (LGPD) passa a incluir os diagnósticos.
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
    ), '[]'::jsonb)
  );
$$;
