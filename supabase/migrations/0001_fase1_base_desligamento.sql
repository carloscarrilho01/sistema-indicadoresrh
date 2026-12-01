-- =====================================================================
-- Painel de Indicadores de RH — Fase 1: Base + Desligamento
-- Rode este arquivo inteiro no SQL Editor do Supabase (uma vez).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------
create type public.papel_usuario as enum ('rh', 'gestor', 'socio');

create type public.tipo_desligamento as enum (
  'pedido_demissao',
  'sem_justa_causa',
  'justa_causa',
  'fim_contrato',
  'acordo'
);

-- ---------------------------------------------------------------------
-- Tabelas base
-- ---------------------------------------------------------------------
create table public.empresas (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  cnpj text,
  meta_turnover numeric(5,2),            -- % mensal aceitável (ex.: 2.50)
  validade_pesquisa_dias int not null default 15,
  pesquisa_anonima_padrao boolean not null default true,
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Perfil de cada usuário do Supabase Auth
create table public.perfis (
  id uuid primary key references auth.users (id) on delete cascade,
  nome text,
  email text,
  is_admin_talent boolean not null default false,  -- consultor talent.rh: vê todas as empresas
  created_at timestamptz not null default now()
);

create table public.areas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  nome text not null,
  gestor_nome text,
  created_at timestamptz not null default now(),
  unique (empresa_id, nome)
);

create table public.cargos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  nome text not null,
  created_at timestamptz not null default now(),
  unique (empresa_id, nome)
);

-- Vínculo usuário ↔ empresa com papel (gestor pode ficar restrito a uma área)
create table public.membros (
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  usuario_id uuid not null references public.perfis (id) on delete cascade,
  papel public.papel_usuario not null,
  area_id uuid references public.areas (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (empresa_id, usuario_id)
);

create table public.colaboradores (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  nome text not null,
  email text,
  data_nascimento date,
  cargo_id uuid references public.cargos (id) on delete set null,
  area_id uuid references public.areas (id) on delete set null,
  gestor_nome text,
  data_admissao date not null,
  data_desligamento date,
  status text not null default 'ativo' check (status in ('ativo', 'desligado')),
  created_at timestamptz not null default now()
);
create index on public.colaboradores (empresa_id, status);
create index on public.colaboradores (empresa_id, data_admissao);

-- Headcount informado pelo RH (sem integração com folha no MVP).
-- area_id nulo = empresa toda.
create table public.headcount_mensal (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  area_id uuid references public.areas (id) on delete cascade,
  mes date not null check (extract(day from mes) = 1),
  quantidade int not null check (quantidade >= 0),
  unique nulls not distinct (empresa_id, area_id, mes)
);

-- ---------------------------------------------------------------------
-- Desligamento
-- ---------------------------------------------------------------------
create table public.desligamentos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  colaborador_id uuid not null references public.colaboradores (id) on delete cascade,
  tipo public.tipo_desligamento not null,
  data_desligamento date not null,
  motivo_rh text,
  created_by uuid references public.perfis (id),
  created_at timestamptz not null default now(),
  unique (colaborador_id)
);
create index on public.desligamentos (empresa_id, data_desligamento);

-- Notas da entrevista qualitativa: tabela separada, visível só para RH
create table public.entrevistas_desligamento (
  desligamento_id uuid primary key references public.desligamentos (id) on delete cascade,
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  notas text not null default '',
  updated_at timestamptz not null default now()
);

-- Convite (link único) da pesquisa de desligamento
create table public.convites_desligamento (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  desligamento_id uuid not null references public.desligamentos (id) on delete cascade,
  token text not null unique default encode(gen_random_bytes(24), 'hex'),
  anonima boolean not null default true,
  expira_em timestamptz not null,
  enviado_em timestamptz not null default now(),
  lembrete_enviado_em timestamptz,
  respondido_em timestamptz,
  unique (desligamento_id)
);

-- Respostas. Quando anônima, não guarda vínculo com o desligamento:
-- só área e faixa de tempo de casa (RF-DS03).
create table public.respostas_desligamento (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  desligamento_id uuid references public.desligamentos (id) on delete set null,
  anonima boolean not null,
  area_id uuid references public.areas (id) on delete set null,
  faixa_tempo_casa text not null,
  mes_desligamento date not null,
  motivo_principal text not null,
  nota_lideranca smallint not null check (nota_lideranca between 1 and 5),
  nota_remuneracao smallint not null check (nota_remuneracao between 1 and 5),
  nota_desenvolvimento smallint not null check (nota_desenvolvimento between 1 and 5),
  nota_ambiente smallint not null check (nota_ambiente between 1 and 5),
  nota_comunicacao smallint not null check (nota_comunicacao between 1 and 5),
  nota_onboarding smallint not null check (nota_onboarding between 1 and 5),
  enps smallint not null check (enps between 0 and 10),
  voltaria text not null check (voltaria in ('sim', 'talvez', 'nao')),
  o_que_evitaria text,
  consentimento boolean not null check (consentimento),
  created_at timestamptz not null default now()
);
create index on public.respostas_desligamento (empresa_id, mes_desligamento);

-- Registro de acesso (LGPD)
create table public.registro_acesso (
  id bigint generated always as identity primary key,
  empresa_id uuid references public.empresas (id) on delete cascade,
  usuario_id uuid references public.perfis (id) on delete set null,
  acao text not null,
  recurso text not null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Funções auxiliares de permissão
-- ---------------------------------------------------------------------
create or replace function public.is_admin_talent()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin_talent from perfis where id = auth.uid()), false)
$$;

create or replace function public.papel_na_empresa(eid uuid)
returns public.papel_usuario language sql stable security definer set search_path = public as $$
  select papel from membros where empresa_id = eid and usuario_id = auth.uid()
$$;

create or replace function public.pode_ler(eid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select is_admin_talent()
      or exists (select 1 from membros where empresa_id = eid and usuario_id = auth.uid())
$$;

create or replace function public.pode_editar(eid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select is_admin_talent() or papel_na_empresa(eid) = 'rh'
$$;

-- Leitura por área: RH, sócio e admin veem tudo; gestor só a própria área
create or replace function public.pode_ler_area(eid uuid, aid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select is_admin_talent()
      or exists (
        select 1 from membros m
         where m.empresa_id = eid and m.usuario_id = auth.uid()
           and (m.papel in ('rh', 'socio') or m.area_id is null or m.area_id = aid)
      )
$$;

-- ---------------------------------------------------------------------
-- Perfil automático ao criar usuário. O PRIMEIRO usuário vira admin talent.rh.
-- ---------------------------------------------------------------------
create or replace function public.criar_perfil()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into perfis (id, nome, email, is_admin_talent)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'nome', split_part(new.email, '@', 1)),
    new.email,
    not exists (select 1 from perfis)
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.criar_perfil();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.empresas enable row level security;
alter table public.perfis enable row level security;
alter table public.membros enable row level security;
alter table public.areas enable row level security;
alter table public.cargos enable row level security;
alter table public.colaboradores enable row level security;
alter table public.headcount_mensal enable row level security;
alter table public.desligamentos enable row level security;
alter table public.entrevistas_desligamento enable row level security;
alter table public.convites_desligamento enable row level security;
alter table public.respostas_desligamento enable row level security;
alter table public.registro_acesso enable row level security;

-- empresas
create policy empresas_select on public.empresas for select to authenticated using (pode_ler(id));
create policy empresas_insert on public.empresas for insert to authenticated with check (is_admin_talent());
create policy empresas_update on public.empresas for update to authenticated using (pode_editar(id)) with check (pode_editar(id));
create policy empresas_delete on public.empresas for delete to authenticated using (is_admin_talent());

-- perfis
create policy perfis_select on public.perfis for select to authenticated using (
  id = auth.uid() or is_admin_talent()
  or exists (
    select 1 from membros m1 join membros m2 on m1.empresa_id = m2.empresa_id
    where m1.usuario_id = auth.uid() and m2.usuario_id = perfis.id
  )
);

-- membros
create policy membros_select on public.membros for select to authenticated using (pode_ler(empresa_id));
create policy membros_write on public.membros for all to authenticated using (pode_editar(empresa_id)) with check (pode_editar(empresa_id));

-- tabelas de cadastro: lê quem é da empresa, edita RH/admin
do $$
declare t text;
begin
  foreach t in array array['areas', 'cargos', 'colaboradores', 'headcount_mensal', 'desligamentos', 'convites_desligamento']
  loop
    execute format('create policy %I on public.%I for select to authenticated using (pode_ler(empresa_id))', t || '_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (pode_editar(empresa_id))', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (pode_editar(empresa_id)) with check (pode_editar(empresa_id))', t || '_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (pode_editar(empresa_id))', t || '_delete', t);
  end loop;
end $$;

-- Gestor só lê colaboradores e desligamentos da própria área
drop policy colaboradores_select on public.colaboradores;
create policy colaboradores_select on public.colaboradores for select to authenticated
  using (pode_ler_area(empresa_id, area_id));

drop policy desligamentos_select on public.desligamentos;
create policy desligamentos_select on public.desligamentos for select to authenticated using (
  exists (select 1 from colaboradores c where c.id = colaborador_id and pode_ler_area(c.empresa_id, c.area_id))
);

-- Notas de entrevista: só RH/admin
create policy entrevistas_all on public.entrevistas_desligamento for all to authenticated
  using (pode_editar(empresa_id)) with check (pode_editar(empresa_id));

-- Convites (links/tokens): só RH/admin
drop policy convites_desligamento_select on public.convites_desligamento;
create policy convites_desligamento_select on public.convites_desligamento for select to authenticated using (pode_editar(empresa_id));

-- Respostas: só RH/admin leem individualmente. Ninguém insere direto (vem pela RPC pública).
create policy respostas_select on public.respostas_desligamento for select to authenticated using (pode_editar(empresa_id));
create policy respostas_delete on public.respostas_desligamento for delete to authenticated using (pode_editar(empresa_id));

-- Registro de acesso
create policy registro_select on public.registro_acesso for select to authenticated using (pode_editar(empresa_id));
create policy registro_insert on public.registro_acesso for insert to authenticated with check (usuario_id = auth.uid() and pode_ler(empresa_id));

-- ---------------------------------------------------------------------
-- RPCs públicas da pesquisa (sem login, por token)
-- ---------------------------------------------------------------------
create or replace function public.obter_pesquisa_desligamento(p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c record;
begin
  select cv.*, e.nome as empresa_nome, col.nome as colaborador_nome
    into c
    from convites_desligamento cv
    join empresas e on e.id = cv.empresa_id
    join desligamentos d on d.id = cv.desligamento_id
    join colaboradores col on col.id = d.colaborador_id
   where cv.token = p_token;

  if not found then
    return jsonb_build_object('status', 'invalido');
  end if;
  if c.respondido_em is not null then
    return jsonb_build_object('status', 'respondida', 'empresa', c.empresa_nome);
  end if;
  if c.expira_em < now() then
    return jsonb_build_object('status', 'expirada', 'empresa', c.empresa_nome);
  end if;

  return jsonb_build_object(
    'status', 'ok',
    'empresa', c.empresa_nome,
    'anonima', c.anonima,
    'primeiro_nome', case when c.anonima then null else split_part(c.colaborador_nome, ' ', 1) end
  );
end;
$$;

create or replace function public.responder_pesquisa_desligamento(p_token text, p jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare
  c record;
  meses int;
  faixa text;
begin
  select cv.*, d.data_desligamento, d.colaborador_id, col.area_id, col.data_admissao
    into c
    from convites_desligamento cv
    join desligamentos d on d.id = cv.desligamento_id
    join colaboradores col on col.id = d.colaborador_id
   where cv.token = p_token
   for update of cv;

  if not found then return 'invalido'; end if;
  if c.respondido_em is not null then return 'respondida'; end if;
  if c.expira_em < now() then return 'expirada'; end if;
  if coalesce((p ->> 'consentimento')::boolean, false) = false then return 'sem_consentimento'; end if;

  meses := (extract(year from age(c.data_desligamento, c.data_admissao)) * 12
          + extract(month from age(c.data_desligamento, c.data_admissao)))::int;
  faixa := case
    when meses < 3 then 'menos de 3 meses'
    when meses < 12 then '3 a 12 meses'
    when meses < 36 then '1 a 3 anos'
    when meses < 60 then '3 a 5 anos'
    else 'mais de 5 anos'
  end;

  insert into respostas_desligamento (
    empresa_id, desligamento_id, anonima, area_id, faixa_tempo_casa, mes_desligamento,
    motivo_principal, nota_lideranca, nota_remuneracao, nota_desenvolvimento,
    nota_ambiente, nota_comunicacao, nota_onboarding, enps, voltaria, o_que_evitaria, consentimento
  ) values (
    c.empresa_id,
    case when c.anonima then null else c.desligamento_id end,
    c.anonima,
    c.area_id,
    faixa,
    date_trunc('month', c.data_desligamento)::date,
    p ->> 'motivo_principal',
    (p ->> 'nota_lideranca')::smallint,
    (p ->> 'nota_remuneracao')::smallint,
    (p ->> 'nota_desenvolvimento')::smallint,
    (p ->> 'nota_ambiente')::smallint,
    (p ->> 'nota_comunicacao')::smallint,
    (p ->> 'nota_onboarding')::smallint,
    (p ->> 'enps')::smallint,
    p ->> 'voltaria',
    nullif(trim(p ->> 'o_que_evitaria'), ''),
    true
  );

  update convites_desligamento set respondido_em = now() where id = c.id;
  return 'ok';
end;
$$;

revoke all on function public.obter_pesquisa_desligamento(text) from public;
revoke all on function public.responder_pesquisa_desligamento(text, jsonb) from public;
grant execute on function public.obter_pesquisa_desligamento(text) to anon, authenticated;
grant execute on function public.responder_pesquisa_desligamento(text, jsonb) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Indicadores agregados da pesquisa (respeita mínimo de 3 respostas — RF-DS04/LGPD)
-- Pode ser chamado por qualquer membro da empresa (inclui gestor e sócio).
-- ---------------------------------------------------------------------
create or replace function public.indicadores_pesquisa_desligamento(
  p_empresa uuid, p_inicio date, p_fim date, p_area uuid default null
)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  n int;
  resultado jsonb;
  area_gestor uuid;
begin
  if not pode_ler(p_empresa) then
    raise exception 'sem permissão';
  end if;

  -- gestor só vê a própria área
  if not is_admin_talent() and papel_na_empresa(p_empresa) = 'gestor' then
    select area_id into area_gestor from membros where empresa_id = p_empresa and usuario_id = auth.uid();
    p_area := area_gestor;
  end if;

  select count(*) into n
    from respostas_desligamento r
   where r.empresa_id = p_empresa
     and r.mes_desligamento between date_trunc('month', p_inicio)::date and p_fim
     and (p_area is null or r.area_id = p_area);

  if n < 3 then
    return jsonb_build_object('respostas', n, 'suficiente', false);
  end if;

  select jsonb_build_object(
    'respostas', n,
    'suficiente', true,
    'enps', round(100.0 * (count(*) filter (where enps >= 9) - count(*) filter (where enps <= 6)) / n),
    'notas', jsonb_build_object(
      'lideranca', round(avg(nota_lideranca), 2),
      'remuneracao', round(avg(nota_remuneracao), 2),
      'desenvolvimento', round(avg(nota_desenvolvimento), 2),
      'ambiente', round(avg(nota_ambiente), 2),
      'comunicacao', round(avg(nota_comunicacao), 2),
      'onboarding', round(avg(nota_onboarding), 2)
    ),
    'voltaria', jsonb_build_object(
      'sim', count(*) filter (where voltaria = 'sim'),
      'talvez', count(*) filter (where voltaria = 'talvez'),
      'nao', count(*) filter (where voltaria = 'nao')
    ),
    'motivos', (
      select coalesce(jsonb_object_agg(motivo_principal, qtd), '{}'::jsonb)
      from (
        select motivo_principal, count(*) qtd
          from respostas_desligamento r2
         where r2.empresa_id = p_empresa
           and r2.mes_desligamento between date_trunc('month', p_inicio)::date and p_fim
           and (p_area is null or r2.area_id = p_area)
         group by motivo_principal
      ) m
    )
  ) into resultado
  from respostas_desligamento r
  where r.empresa_id = p_empresa
    and r.mes_desligamento between date_trunc('month', p_inicio)::date and p_fim
    and (p_area is null or r.area_id = p_area);

  return resultado;
end;
$$;

revoke all on function public.indicadores_pesquisa_desligamento(uuid, date, date, uuid) from public;
grant execute on function public.indicadores_pesquisa_desligamento(uuid, date, date, uuid) to authenticated;
