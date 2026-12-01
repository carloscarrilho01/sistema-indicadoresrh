-- =====================================================================
-- Fase 2 — R&S: vagas, funil de etapas, candidatos (PRD — Módulo R&S)
-- =====================================================================

-- Etapas do funil, editáveis por empresa. "proposta" e "contratado" têm papel fixo nos indicadores.
create table public.etapas_funil (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  nome text not null,
  ordem int not null,
  tipo text not null default 'normal' check (tipo in ('normal', 'proposta', 'contratado')),
  unique (empresa_id, ordem) deferrable initially deferred
);

create or replace function public.criar_etapas_padrao(eid uuid)
returns void language sql security definer set search_path = public as $$
  insert into etapas_funil (empresa_id, nome, ordem, tipo) values
    (eid, 'Triagem de currículo', 1, 'normal'),
    (eid, 'Entrevista com RH', 2, 'normal'),
    (eid, 'Teste / case técnico', 3, 'normal'),
    (eid, 'Entrevista com gestor', 4, 'normal'),
    (eid, 'Proposta', 5, 'proposta'),
    (eid, 'Contratado', 6, 'contratado');
$$;

create or replace function public.trg_empresa_etapas()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform criar_etapas_padrao(new.id);
  return new;
end;
$$;
create trigger empresa_etapas_padrao after insert on public.empresas
  for each row execute function public.trg_empresa_etapas();

-- Empresas já existentes recebem o funil padrão
select public.criar_etapas_padrao(e.id) from public.empresas e
 where not exists (select 1 from public.etapas_funil f where f.empresa_id = e.id);

-- Vagas
create table public.vagas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  titulo text not null,
  cargo_id uuid references public.cargos (id) on delete set null,
  area_id uuid references public.areas (id) on delete set null,
  gestor_nome text,
  motivo text not null check (motivo in ('aumento_quadro', 'substituicao')),
  tipo_contrato text not null check (tipo_contrato in ('clt', 'pj', 'estagio', 'temporario')),
  salario_min numeric(12,2),
  salario_max numeric(12,2),
  quantidade int not null default 1 check (quantidade > 0),
  data_abertura date not null default current_date,
  prazo date,                                  -- data desejada de fechamento (SLA)
  status text not null default 'aberta'
    check (status in ('aberta', 'em_andamento', 'pausada', 'fechada', 'cancelada')),
  data_fechamento date,
  custo numeric(12,2),                         -- custos lançados (anúncios, consultoria…) — opcional
  desligamento_id uuid references public.desligamentos (id) on delete set null,  -- RF-RS06
  observacoes text,
  created_by uuid references public.perfis (id),
  created_at timestamptz not null default now()
);
create index on public.vagas (empresa_id, status);

-- Histórico de status (RF-RS02)
create table public.vagas_historico (
  id bigint generated always as identity primary key,
  vaga_id uuid not null references public.vagas (id) on delete cascade,
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  status text not null,
  usuario_id uuid references public.perfis (id) on delete set null,
  em timestamptz not null default now()
);

create or replace function public.trg_vaga_historico()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into vagas_historico (vaga_id, empresa_id, status, usuario_id)
    values (new.id, new.empresa_id, new.status, auth.uid());
  end if;
  return new;
end;
$$;
create trigger vaga_historico after insert or update of status on public.vagas
  for each row execute function public.trg_vaga_historico();

-- Candidatos
create table public.candidatos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  vaga_id uuid not null references public.vagas (id) on delete cascade,
  nome text not null,
  email text,
  telefone text,
  origem text not null check (origem in ('indicacao', 'linkedin', 'site', 'banco_talentos', 'parceiro', 'outro')),
  etapa_id uuid references public.etapas_funil (id) on delete set null,
  ordem_max int not null default 1,           -- etapa mais avançada alcançada (para conversão do funil)
  situacao text not null default 'ativo' check (situacao in ('ativo', 'reprovado', 'desistiu', 'contratado')),
  motivo_saida text,                          -- RF-RS04
  colaborador_id uuid references public.colaboradores (id) on delete set null,  -- RF-RS05
  data_contratacao date,
  anonimizado boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.candidatos (vaga_id);
create index on public.candidatos (empresa_id, situacao);

-- RLS
alter table public.etapas_funil enable row level security;
alter table public.vagas enable row level security;
alter table public.vagas_historico enable row level security;
alter table public.candidatos enable row level security;

create policy etapas_select on public.etapas_funil for select to authenticated using (pode_ler(empresa_id));
create policy etapas_write on public.etapas_funil for all to authenticated using (pode_editar(empresa_id)) with check (pode_editar(empresa_id));

-- Gestor vê as vagas da própria área
create policy vagas_select on public.vagas for select to authenticated using (pode_ler_area(empresa_id, area_id));
create policy vagas_write on public.vagas for all to authenticated using (pode_editar(empresa_id)) with check (pode_editar(empresa_id));

create policy vagas_hist_select on public.vagas_historico for select to authenticated using (
  exists (select 1 from vagas v where v.id = vaga_id and pode_ler_area(v.empresa_id, v.area_id))
);

create policy candidatos_select on public.candidatos for select to authenticated using (
  exists (select 1 from vagas v where v.id = vaga_id and pode_ler_area(v.empresa_id, v.area_id))
);
create policy candidatos_write on public.candidatos for all to authenticated using (pode_editar(empresa_id)) with check (pode_editar(empresa_id));

-- ---------------------------------------------------------------------
-- LGPD: anonimiza candidatos não contratados após N meses (padrão 12)
-- ---------------------------------------------------------------------
alter table public.empresas add column if not exists meses_retencao_candidatos int not null default 12;

create or replace function public.anonimizar_candidatos_antigos()
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update candidatos c
     set nome = 'Candidato anonimizado', email = null, telefone = null, motivo_saida = null, anonimizado = true
    from empresas e
   where e.id = c.empresa_id
     and not c.anonimizado
     and c.situacao <> 'contratado'
     and c.updated_at < now() - make_interval(months => e.meses_retencao_candidatos);
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.anonimizar_candidatos_antigos() from public;

-- Agenda diária com pg_cron, se disponível no projeto
do $$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('anonimizar-candidatos', '0 6 * * *', 'select public.anonimizar_candidatos_antigos()');
exception when others then
  raise notice 'pg_cron indisponível — rode public.anonimizar_candidatos_antigos() manualmente: %', sqlerrm;
end $$;

-- Contexto rápido passa a incluir nada novo; etapas são lidas por página.
