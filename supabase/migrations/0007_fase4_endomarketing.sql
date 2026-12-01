-- =====================================================================
-- Fase 4 — Endomarketing (PRD — Módulo Calendário de endomarketing)
-- =====================================================================

create table public.acoes_endomarketing (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  titulo text not null,
  data date not null,
  categoria text not null check (categoria in (
    'datas_comemorativas', 'saude_bem_estar', 'reconhecimento', 'integracao_cultura',
    'comunicacao_interna', 'desenvolvimento', 'diversidade_inclusao')),
  publico text not null default 'todos' check (publico in ('todos', 'area', 'grupo')),
  area_id uuid references public.areas (id) on delete set null,
  grupo_descricao text,
  publico_alvo int check (publico_alvo is null or publico_alvo >= 0),   -- nº de pessoas convidadas (adesão)
  responsavel text,
  canal text not null default 'presencial' check (canal in ('presencial', 'email', 'whatsapp', 'mural', 'online')),
  orcamento_previsto numeric(12,2),
  orcamento_realizado numeric(12,2),
  status text not null default 'planejada' check (status in ('planejada', 'em_preparacao', 'realizada', 'cancelada')),
  lembrete_dias int not null default 7 check (lembrete_dias between 0 and 90),
  participantes int check (participantes is null or participantes >= 0),
  descricao text,
  token_pesquisa text not null unique default encode(gen_random_bytes(18), 'hex'),
  created_at timestamptz not null default now()
);
create index on public.acoes_endomarketing (empresa_id, data);

-- Pesquisa rápida pós-ação (RF-EM06): link único por ação, várias respostas, anônima
create table public.respostas_acao (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  acao_id uuid not null references public.acoes_endomarketing (id) on delete cascade,
  nota smallint not null check (nota between 1 and 5),
  comentario text,
  created_at timestamptz not null default now()
);
create index on public.respostas_acao (acao_id);

-- Fotos e materiais (RF-EM07) — arquivos no Storage, metadados aqui
create table public.anexos_acao (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  acao_id uuid not null references public.acoes_endomarketing (id) on delete cascade,
  caminho text not null unique,
  nome text not null,
  tipo text,
  tamanho bigint,
  created_at timestamptz not null default now()
);

-- Biblioteca de datas comemorativas (RF-EM03): empresa_id nulo = biblioteca geral
create table public.datas_comemorativas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid references public.empresas (id) on delete cascade,
  nome text not null,
  mes smallint not null check (mes between 1 and 12),
  dia smallint check (dia between 1 and 31),             -- nulo = campanha do mês inteiro
  regra text check (regra in ('segundo_domingo')),        -- datas móveis
  categoria text not null default 'datas_comemorativas'
);

insert into public.datas_comemorativas (nome, mes, dia, regra, categoria) values
  ('Confraternização Universal', 1, 1, null, 'datas_comemorativas'),
  ('Janeiro Branco — saúde mental', 1, null, null, 'saude_bem_estar'),
  ('Dia Internacional da Mulher', 3, 8, null, 'diversidade_inclusao'),
  ('Dia Mundial da Saúde', 4, 7, null, 'saude_bem_estar'),
  ('Abril Verde — segurança no trabalho', 4, null, null, 'saude_bem_estar'),
  ('Dia Mundial da Segurança e Saúde no Trabalho', 4, 28, null, 'saude_bem_estar'),
  ('Dia do Trabalho', 5, 1, null, 'datas_comemorativas'),
  ('Dia das Mães', 5, null, 'segundo_domingo', 'datas_comemorativas'),
  ('Maio Amarelo — segurança no trânsito', 5, null, null, 'saude_bem_estar'),
  ('Dia Mundial do Meio Ambiente', 6, 5, null, 'integracao_cultura'),
  ('Festa Junina', 6, null, null, 'integracao_cultura'),
  ('Dia do Orgulho LGBTQIA+', 6, 28, null, 'diversidade_inclusao'),
  ('Dia do Amigo', 7, 20, null, 'integracao_cultura'),
  ('Dia dos Pais', 8, null, 'segundo_domingo', 'datas_comemorativas'),
  ('Agosto Lilás — combate à violência contra a mulher', 8, null, null, 'diversidade_inclusao'),
  ('Setembro Amarelo — prevenção ao suicídio', 9, null, null, 'saude_bem_estar'),
  ('Dia Nacional de Luta da Pessoa com Deficiência', 9, 21, null, 'diversidade_inclusao'),
  ('Outubro Rosa — prevenção ao câncer de mama', 10, null, null, 'saude_bem_estar'),
  ('Dia das Crianças', 10, 12, null, 'datas_comemorativas'),
  ('Dia do Professor', 10, 15, null, 'reconhecimento'),
  ('Novembro Azul — saúde do homem', 11, null, null, 'saude_bem_estar'),
  ('Dia da Consciência Negra', 11, 20, null, 'diversidade_inclusao'),
  ('Dia Internacional da Pessoa com Deficiência', 12, 3, null, 'diversidade_inclusao'),
  ('Dia do Engenheiro', 12, 11, null, 'reconhecimento'),
  ('Natal', 12, 25, null, 'datas_comemorativas');

-- Metas por indicador (RF-DB02) ficam em empresas.config -> 'metas'

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.acoes_endomarketing enable row level security;
alter table public.respostas_acao enable row level security;
alter table public.anexos_acao enable row level security;
alter table public.datas_comemorativas enable row level security;

create policy acoes_select on public.acoes_endomarketing for select to authenticated using (pode_ler(empresa_id));
create policy acoes_write on public.acoes_endomarketing for all to authenticated using (pode_editar(empresa_id)) with check (pode_editar(empresa_id));

create policy resp_acao_select on public.respostas_acao for select to authenticated using (pode_editar(empresa_id));
create policy resp_acao_delete on public.respostas_acao for delete to authenticated using (pode_editar(empresa_id));

create policy anexos_select on public.anexos_acao for select to authenticated using (pode_ler(empresa_id));
create policy anexos_write on public.anexos_acao for all to authenticated using (pode_editar(empresa_id)) with check (pode_editar(empresa_id));

create policy datas_select on public.datas_comemorativas for select to authenticated using (empresa_id is null or pode_ler(empresa_id));
create policy datas_write on public.datas_comemorativas for all to authenticated
  using (empresa_id is not null and pode_editar(empresa_id)) with check (empresa_id is not null and pode_editar(empresa_id));

-- ---------------------------------------------------------------------
-- Storage: bucket privado; arquivos em <empresa_id>/<acao_id>/<arquivo>
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('endomarketing', 'endomarketing', false, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf',
              'application/vnd.openxmlformats-officedocument.presentationml.presentation',
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do nothing;

create or replace function public.empresa_do_caminho(caminho text)
returns uuid language plpgsql immutable as $$
begin
  return split_part(caminho, '/', 1)::uuid;
exception when others then
  return null;
end;
$$;

create policy endomkt_ler on storage.objects for select to authenticated
  using (bucket_id = 'endomarketing' and public.pode_ler(public.empresa_do_caminho(name)));
create policy endomkt_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'endomarketing' and public.pode_editar(public.empresa_do_caminho(name)));
create policy endomkt_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'endomarketing' and public.pode_editar(public.empresa_do_caminho(name)));

-- ---------------------------------------------------------------------
-- Pesquisa pública pós-ação
-- ---------------------------------------------------------------------
create or replace function public.obter_pesquisa_acao(p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare a record;
begin
  select ac.titulo, ac.data, ac.status, e.nome as empresa into a
    from acoes_endomarketing ac join empresas e on e.id = ac.empresa_id
   where ac.token_pesquisa = p_token;
  if not found or a.status = 'cancelada' then return jsonb_build_object('status', 'invalido'); end if;
  if a.data > current_date then return jsonb_build_object('status', 'indisponivel', 'empresa', a.empresa, 'titulo', a.titulo, 'data', a.data); end if;
  if a.data < current_date - 30 then return jsonb_build_object('status', 'expirada', 'empresa', a.empresa); end if;
  return jsonb_build_object('status', 'ok', 'empresa', a.empresa, 'titulo', a.titulo, 'data', a.data);
end;
$$;

create or replace function public.responder_pesquisa_acao(p_token text, p_nota int, p_comentario text)
returns text language plpgsql security definer set search_path = public as $$
declare a record;
begin
  select id, empresa_id, data, status into a from acoes_endomarketing where token_pesquisa = p_token;
  if not found or a.status = 'cancelada' then return 'invalido'; end if;
  if a.data > current_date then return 'indisponivel'; end if;
  if a.data < current_date - 30 then return 'expirada'; end if;
  if p_nota is null or p_nota < 1 or p_nota > 5 then return 'nota_invalida'; end if;
  -- trava simples contra abuso: no máximo 2.000 respostas por ação
  if (select count(*) from respostas_acao where acao_id = a.id) >= 2000 then return 'limite'; end if;
  insert into respostas_acao (empresa_id, acao_id, nota, comentario)
  values (a.empresa_id, a.id, p_nota, nullif(left(trim(p_comentario), 2000), ''));
  return 'ok';
end;
$$;

-- Satisfação por ação (média só com 3+ respostas) — qualquer membro da empresa
create or replace function public.satisfacao_acoes(p_empresa uuid)
returns table (acao_id uuid, respostas int, media numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not pode_ler(p_empresa) then raise exception 'sem permissão'; end if;
  return query
    select r.acao_id, count(*)::int, case when count(*) >= 3 then round(avg(r.nota), 2) end
      from respostas_acao r where r.empresa_id = p_empresa group by r.acao_id;
end;
$$;

revoke all on function public.obter_pesquisa_acao(text) from public;
revoke all on function public.responder_pesquisa_acao(text, int, text) from public;
revoke all on function public.satisfacao_acoes(uuid) from public;
grant execute on function public.obter_pesquisa_acao(text) to anon, authenticated;
grant execute on function public.responder_pesquisa_acao(text, int, text) to anon, authenticated;
grant execute on function public.satisfacao_acoes(uuid) to authenticated;
