-- =====================================================================
-- Fase 3 — Onboarding: trilhas, tarefas, pesquisas 30/60/90 (PRD — Módulo Onboarding)
-- =====================================================================

-- ---------------------------------------------------------------------
-- Modelos de trilha (editáveis por empresa e por cargo)
-- ---------------------------------------------------------------------
create table public.modelos_trilha (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  nome text not null,
  cargo_id uuid references public.cargos (id) on delete set null,  -- nulo = modelo geral
  padrao boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index modelos_um_padrao on public.modelos_trilha (empresa_id) where padrao;

create table public.modelo_tarefas (
  id uuid primary key default gen_random_uuid(),
  modelo_id uuid not null references public.modelos_trilha (id) on delete cascade,
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  fase text not null check (fase in ('pre_admissao', 'dia_1', 'semana_1', 'd30', 'd60', 'd90')),
  titulo text not null,
  responsavel text not null check (responsavel in ('rh', 'gestor', 'ti', 'socios', 'colaborador')),
  dias int not null,                       -- prazo relativo à admissão (negativo = antes)
  tipo text not null default 'tarefa' check (tipo in ('tarefa', 'integracao')),
  ordem int not null default 0
);
create index on public.modelo_tarefas (modelo_id);

create or replace function public.criar_modelo_padrao(eid uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare mid uuid;
begin
  insert into modelos_trilha (empresa_id, nome, padrao) values (eid, 'Trilha padrão', true) returning id into mid;
  insert into modelo_tarefas (modelo_id, empresa_id, fase, titulo, responsavel, dias, tipo, ordem) values
    (mid, eid, 'pre_admissao', 'Receber e conferir documentação admissional', 'rh', -5, 'tarefa', 1),
    (mid, eid, 'pre_admissao', 'Criar e-mail e liberar acessos aos sistemas', 'ti', -2, 'tarefa', 2),
    (mid, eid, 'pre_admissao', 'Preparar kit de boas-vindas', 'rh', -2, 'tarefa', 3),
    (mid, eid, 'pre_admissao', 'Avisar o time sobre a chegada', 'gestor', -1, 'tarefa', 4),
    (mid, eid, 'dia_1', 'Recepção e boas-vindas', 'rh', 0, 'tarefa', 5),
    (mid, eid, 'dia_1', 'Apresentação da empresa', 'rh', 0, 'tarefa', 6),
    (mid, eid, 'dia_1', 'Definir padrinho/madrinha', 'gestor', 0, 'tarefa', 7),
    (mid, eid, 'semana_1', 'Encontro de integração com sócios ("Bem-vindos")', 'socios', 7, 'integracao', 8),
    (mid, eid, 'semana_1', 'Treinamentos obrigatórios', 'rh', 7, 'tarefa', 9),
    (mid, eid, 'd30', '1:1 com o gestor (30 dias)', 'gestor', 30, 'tarefa', 10),
    (mid, eid, 'd60', '1:1 de acompanhamento (60 dias)', 'gestor', 60, 'tarefa', 11),
    (mid, eid, 'd90', 'Avaliação do período de experiência', 'gestor', 88, 'tarefa', 12);
  return mid;
end;
$$;

create or replace function public.trg_empresa_modelo()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform criar_modelo_padrao(new.id);
  return new;
end;
$$;
create trigger empresa_modelo_padrao after insert on public.empresas
  for each row execute function public.trg_empresa_modelo();

select public.criar_modelo_padrao(e.id) from public.empresas e
 where not exists (select 1 from public.modelos_trilha m where m.empresa_id = e.id);

-- ---------------------------------------------------------------------
-- Onboarding de cada colaborador
-- ---------------------------------------------------------------------
create table public.onboardings (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  colaborador_id uuid not null unique references public.colaboradores (id) on delete cascade,
  modelo_id uuid references public.modelos_trilha (id) on delete set null,
  data_admissao date not null,
  anonima boolean not null default true,     -- pesquisas 30/60/90 anônimas?
  status text not null default 'em_andamento' check (status in ('em_andamento', 'concluido', 'cancelado')),
  concluido_em timestamptz,
  created_at timestamptz not null default now()
);
create index on public.onboardings (empresa_id, status);

create table public.onboarding_tarefas (
  id uuid primary key default gen_random_uuid(),
  onboarding_id uuid not null references public.onboardings (id) on delete cascade,
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  fase text not null,
  titulo text not null,
  responsavel text not null,
  tipo text not null default 'tarefa',
  prazo date not null,
  ordem int not null default 0,
  status text not null default 'pendente' check (status in ('pendente', 'concluida', 'nao_aplica')),
  concluida_em date,
  concluida_por uuid references public.perfis (id) on delete set null
);
create index on public.onboarding_tarefas (onboarding_id);
create index on public.onboarding_tarefas (empresa_id, status, prazo);

-- Convites das pesquisas 30/60/90 (link único, liberado na data do marco)
create table public.convites_onboarding (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  onboarding_id uuid not null references public.onboardings (id) on delete cascade,
  marco int not null check (marco in (30, 60, 90)),
  token text not null unique default encode(gen_random_bytes(24), 'hex'),
  disponivel_em date not null,
  expira_em date not null,
  enviado_em timestamptz,
  respondido_em timestamptz,
  unique (onboarding_id, marco)
);

create table public.respostas_onboarding (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  onboarding_id uuid references public.onboardings (id) on delete set null,  -- nulo se anônima
  marco int not null,
  area_id uuid references public.areas (id) on delete set null,
  mes_admissao date not null,
  nota_clareza smallint not null check (nota_clareza between 1 and 5),
  nota_apoio_gestor smallint not null check (nota_apoio_gestor between 1 and 5),
  nota_acolhimento smallint not null check (nota_acolhimento between 1 and 5),
  nota_ferramentas smallint not null check (nota_ferramentas between 1 and 5),
  nota_pertencimento smallint not null check (nota_pertencimento between 1 and 5),
  comentario text,
  created_at timestamptz not null default now()
);
create index on public.respostas_onboarding (empresa_id, mes_admissao);

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.modelos_trilha enable row level security;
alter table public.modelo_tarefas enable row level security;
alter table public.onboardings enable row level security;
alter table public.onboarding_tarefas enable row level security;
alter table public.convites_onboarding enable row level security;
alter table public.respostas_onboarding enable row level security;

create policy modelos_select on public.modelos_trilha for select to authenticated using (pode_ler(empresa_id));
create policy modelos_write on public.modelos_trilha for all to authenticated using (pode_editar(empresa_id)) with check (pode_editar(empresa_id));
create policy modelo_tarefas_select on public.modelo_tarefas for select to authenticated using (pode_ler(empresa_id));
create policy modelo_tarefas_write on public.modelo_tarefas for all to authenticated using (pode_editar(empresa_id)) with check (pode_editar(empresa_id));

-- Gestor vê o onboarding do próprio time
create policy onboardings_select on public.onboardings for select to authenticated using (
  exists (select 1 from colaboradores c where c.id = colaborador_id and pode_ler_area(c.empresa_id, c.area_id))
);
create policy onboardings_write on public.onboardings for all to authenticated using (pode_editar(empresa_id)) with check (pode_editar(empresa_id));

create policy ob_tarefas_select on public.onboarding_tarefas for select to authenticated using (
  exists (
    select 1 from onboardings o join colaboradores c on c.id = o.colaborador_id
     where o.id = onboarding_id and pode_ler_area(c.empresa_id, c.area_id)
  )
);
create policy ob_tarefas_write on public.onboarding_tarefas for all to authenticated using (pode_editar(empresa_id)) with check (pode_editar(empresa_id));

create policy conv_ob_all on public.convites_onboarding for all to authenticated using (pode_editar(empresa_id)) with check (pode_editar(empresa_id));
create policy resp_ob_select on public.respostas_onboarding for select to authenticated using (pode_editar(empresa_id));
create policy resp_ob_delete on public.respostas_onboarding for delete to authenticated using (pode_editar(empresa_id));

-- ---------------------------------------------------------------------
-- Iniciar onboarding (RF-ON01/02): aplica o modelo e gera tarefas + convites 30/60/90
-- ---------------------------------------------------------------------
create or replace function public.iniciar_onboarding(p_colaborador uuid, p_modelo uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  c record;
  emp record;
  mid uuid;
  oid uuid;
  m int;
begin
  select * into c from colaboradores where id = p_colaborador;
  if not found then raise exception 'colaborador não encontrado'; end if;
  if not pode_editar(c.empresa_id) then raise exception 'sem permissão'; end if;

  select id into oid from onboardings where colaborador_id = p_colaborador;
  if oid is not null then return oid; end if;

  select * into emp from empresas where id = c.empresa_id;

  -- Modelo: o informado; senão o do cargo; senão o padrão
  mid := p_modelo;
  if mid is null then
    select id into mid from modelos_trilha where empresa_id = c.empresa_id and cargo_id = c.cargo_id limit 1;
  end if;
  if mid is null then
    select id into mid from modelos_trilha where empresa_id = c.empresa_id and padrao limit 1;
  end if;

  insert into onboardings (empresa_id, colaborador_id, modelo_id, data_admissao, anonima)
  values (c.empresa_id, c.id, mid, c.data_admissao, emp.pesquisa_anonima_padrao)
  returning id into oid;

  insert into onboarding_tarefas (onboarding_id, empresa_id, fase, titulo, responsavel, tipo, prazo, ordem)
  select oid, c.empresa_id, t.fase, t.titulo, t.responsavel, t.tipo, c.data_admissao + t.dias, t.ordem
    from modelo_tarefas t where t.modelo_id = mid;

  foreach m in array array[30, 60, 90] loop
    insert into convites_onboarding (empresa_id, onboarding_id, marco, disponivel_em, expira_em)
    values (c.empresa_id, oid, m, c.data_admissao + m, c.data_admissao + m + emp.validade_pesquisa_dias);
  end loop;

  return oid;
end;
$$;

-- ---------------------------------------------------------------------
-- Concluir tarefa: RH/admin em todas; gestor nas do próprio time; sócio nas de "socios"
-- ---------------------------------------------------------------------
create or replace function public.concluir_tarefa_onboarding(p_tarefa uuid, p_status text)
returns text language plpgsql security definer set search_path = public as $$
declare
  t record;
  papel papel_usuario;
  pode boolean;
begin
  if p_status not in ('pendente', 'concluida', 'nao_aplica') then return 'status_invalido'; end if;

  select ot.*, c.area_id, o.status as ob_status into t
    from onboarding_tarefas ot
    join onboardings o on o.id = ot.onboarding_id
    join colaboradores c on c.id = o.colaborador_id
   where ot.id = p_tarefa;
  if not found then return 'nao_encontrada'; end if;

  papel := papel_na_empresa(t.empresa_id);
  pode := pode_editar(t.empresa_id)
       or (papel = 'gestor' and t.responsavel = 'gestor' and pode_ler_area(t.empresa_id, t.area_id))
       or (papel = 'socio' and t.responsavel = 'socios');
  if not pode then return 'sem_permissao'; end if;

  update onboarding_tarefas
     set status = p_status,
         concluida_em = case when p_status = 'pendente' then null else current_date end,
         concluida_por = case when p_status = 'pendente' then null else auth.uid() end
   where id = p_tarefa;

  -- Trilha toda resolvida → onboarding concluído (e vice-versa)
  if not exists (select 1 from onboarding_tarefas where onboarding_id = t.onboarding_id and status = 'pendente') then
    update onboardings set status = 'concluido', concluido_em = now()
     where id = t.onboarding_id and status = 'em_andamento';
  else
    update onboardings set status = 'em_andamento', concluido_em = null
     where id = t.onboarding_id and status = 'concluido';
  end if;
  return 'ok';
end;
$$;

-- ---------------------------------------------------------------------
-- Pesquisa pública 30/60/90
-- ---------------------------------------------------------------------
create or replace function public.obter_pesquisa_onboarding(p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c record;
begin
  select cv.*, e.nome as empresa_nome, col.nome as colaborador_nome, o.anonima, o.status as ob_status
    into c
    from convites_onboarding cv
    join onboardings o on o.id = cv.onboarding_id
    join empresas e on e.id = cv.empresa_id
    join colaboradores col on col.id = o.colaborador_id
   where cv.token = p_token;

  if not found or c.ob_status = 'cancelado' then return jsonb_build_object('status', 'invalido'); end if;
  if c.respondido_em is not null then return jsonb_build_object('status', 'respondida', 'empresa', c.empresa_nome); end if;
  if c.expira_em < current_date then return jsonb_build_object('status', 'expirada', 'empresa', c.empresa_nome); end if;
  if c.disponivel_em > current_date then
    return jsonb_build_object('status', 'indisponivel', 'empresa', c.empresa_nome, 'disponivel_em', c.disponivel_em);
  end if;
  return jsonb_build_object(
    'status', 'ok',
    'empresa', c.empresa_nome,
    'marco', c.marco,
    'anonima', c.anonima,
    'primeiro_nome', split_part(c.colaborador_nome, ' ', 1)
  );
end;
$$;

create or replace function public.responder_pesquisa_onboarding(p_token text, p jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare c record;
begin
  select cv.*, o.anonima, o.data_admissao, o.status as ob_status, col.area_id
    into c
    from convites_onboarding cv
    join onboardings o on o.id = cv.onboarding_id
    join colaboradores col on col.id = o.colaborador_id
   where cv.token = p_token
   for update of cv;

  if not found or c.ob_status = 'cancelado' then return 'invalido'; end if;
  if c.respondido_em is not null then return 'respondida'; end if;
  if c.expira_em < current_date then return 'expirada'; end if;
  if c.disponivel_em > current_date then return 'indisponivel'; end if;
  if coalesce((p ->> 'consentimento')::boolean, false) = false then return 'sem_consentimento'; end if;

  insert into respostas_onboarding (
    empresa_id, onboarding_id, marco, area_id, mes_admissao,
    nota_clareza, nota_apoio_gestor, nota_acolhimento, nota_ferramentas, nota_pertencimento, comentario
  ) values (
    c.empresa_id,
    case when c.anonima then null else c.onboarding_id end,
    c.marco,
    c.area_id,
    date_trunc('month', c.data_admissao)::date,
    (p ->> 'nota_clareza')::smallint,
    (p ->> 'nota_apoio_gestor')::smallint,
    (p ->> 'nota_acolhimento')::smallint,
    (p ->> 'nota_ferramentas')::smallint,
    (p ->> 'nota_pertencimento')::smallint,
    nullif(trim(p ->> 'comentario'), '')
  );
  update convites_onboarding set respondido_em = now() where id = c.id;
  return 'ok';
end;
$$;

-- Indicadores agregados da pesquisa (mínimo de 3 respostas por marco)
create or replace function public.indicadores_pesquisa_onboarding(
  p_empresa uuid, p_inicio date, p_fim date, p_area uuid default null
)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  resultado jsonb := '{}'::jsonb;
  m int;
  n int;
  linha jsonb;
begin
  if not pode_ler(p_empresa) then raise exception 'sem permissão'; end if;
  if not is_admin_talent() and papel_na_empresa(p_empresa) = 'gestor' then
    select area_id into p_area from membros where empresa_id = p_empresa and usuario_id = auth.uid();
  end if;

  foreach m in array array[30, 60, 90] loop
    select count(*) into n from respostas_onboarding r
     where r.empresa_id = p_empresa and r.marco = m
       and r.mes_admissao between date_trunc('month', p_inicio)::date and p_fim
       and (p_area is null or r.area_id = p_area);

    if n < 3 then
      linha := jsonb_build_object('respostas', n, 'suficiente', false);
    else
      select jsonb_build_object(
        'respostas', n,
        'suficiente', true,
        'media', round(avg((nota_clareza + nota_apoio_gestor + nota_acolhimento + nota_ferramentas + nota_pertencimento) / 5.0), 2),
        'notas', jsonb_build_object(
          'clareza', round(avg(nota_clareza), 2),
          'apoio_gestor', round(avg(nota_apoio_gestor), 2),
          'acolhimento', round(avg(nota_acolhimento), 2),
          'ferramentas', round(avg(nota_ferramentas), 2),
          'pertencimento', round(avg(nota_pertencimento), 2)
        )
      ) into linha
      from respostas_onboarding r
      where r.empresa_id = p_empresa and r.marco = m
        and r.mes_admissao between date_trunc('month', p_inicio)::date and p_fim
        and (p_area is null or r.area_id = p_area);
    end if;
    resultado := resultado || jsonb_build_object(m::text, linha);
  end loop;
  return resultado;
end;
$$;

revoke all on function public.iniciar_onboarding(uuid, uuid) from public;
revoke all on function public.concluir_tarefa_onboarding(uuid, text) from public;
revoke all on function public.obter_pesquisa_onboarding(text) from public;
revoke all on function public.responder_pesquisa_onboarding(text, jsonb) from public;
revoke all on function public.indicadores_pesquisa_onboarding(uuid, date, date, uuid) from public;
revoke all on function public.criar_modelo_padrao(uuid) from public;

grant execute on function public.iniciar_onboarding(uuid, uuid) to authenticated;
grant execute on function public.concluir_tarefa_onboarding(uuid, text) to authenticated;
grant execute on function public.obter_pesquisa_onboarding(text) to anon, authenticated;
grant execute on function public.responder_pesquisa_onboarding(text, jsonb) to anon, authenticated;
grant execute on function public.indicadores_pesquisa_onboarding(uuid, date, date, uuid) to authenticated;
