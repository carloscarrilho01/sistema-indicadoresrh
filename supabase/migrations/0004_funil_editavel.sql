-- Edição do funil: reordenar / excluir etapas mantendo coerente o "ordem_max" dos candidatos

-- Reordena todas as etapas da empresa conforme p_ids (lista completa, na nova ordem)
create or replace function public.reordenar_etapas(p_empresa uuid, p_ids uuid[])
returns void language plpgsql security definer set search_path = public as $$
declare
  total int;
begin
  if not pode_editar(p_empresa) then raise exception 'sem permissão'; end if;
  select count(*) into total from etapas_funil where empresa_id = p_empresa;
  if total <> coalesce(array_length(p_ids, 1), 0)
     or exists (select 1 from unnest(p_ids) u(id) where not exists (select 1 from etapas_funil e where e.id = u.id and e.empresa_id = p_empresa)) then
    raise exception 'lista de etapas inválida';
  end if;
  if (select tipo from etapas_funil where id = p_ids[total]) <> 'contratado' then
    raise exception 'A etapa "Contratado" precisa ser a última';
  end if;

  -- Remapeia a etapa máxima alcançada pelos candidatos
  update candidatos c
     set ordem_max = n.nova
    from etapas_funil e
    join (select id, ord::int as nova from unnest(p_ids) with ordinality u(id, ord)) n on n.id = e.id
   where e.empresa_id = p_empresa and c.empresa_id = p_empresa and c.ordem_max = e.ordem;

  update etapas_funil e
     set ordem = n.nova
    from (select id, ord::int as nova from unnest(p_ids) with ordinality u(id, ord)) n
   where e.id = n.id;
end;
$$;

-- Exclui uma etapa "normal" sem candidatos parados nela
create or replace function public.excluir_etapa(p_etapa uuid)
returns text language plpgsql security definer set search_path = public as $$
declare e record;
begin
  select * into e from etapas_funil where id = p_etapa;
  if not found then return 'nao_encontrada'; end if;
  if not pode_editar(e.empresa_id) then raise exception 'sem permissão'; end if;
  if e.tipo <> 'normal' then return 'fixa'; end if;
  if exists (select 1 from candidatos where etapa_id = p_etapa and situacao = 'ativo') then return 'em_uso'; end if;

  update candidatos set etapa_id = null where etapa_id = p_etapa;
  update candidatos set ordem_max = greatest(ordem_max - 1, 1)
   where empresa_id = e.empresa_id and ordem_max >= e.ordem;
  delete from etapas_funil where id = p_etapa;
  update etapas_funil set ordem = ordem - 1 where empresa_id = e.empresa_id and ordem > e.ordem;
  return 'ok';
end;
$$;

revoke all on function public.reordenar_etapas(uuid, uuid[]) from public;
revoke all on function public.excluir_etapa(uuid) from public;
grant execute on function public.reordenar_etapas(uuid, uuid[]) to authenticated;
grant execute on function public.excluir_etapa(uuid) to authenticated;
