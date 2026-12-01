-- Contexto do usuário em UMA consulta (perfil + empresas acessíveis + vínculos),
-- para reduzir idas ao banco a cada troca de página.
create or replace function public.meu_contexto()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'perfil', (select to_jsonb(p) from (select nome, email, is_admin_talent from perfis where id = auth.uid()) p),
    'empresas', coalesce((
      select jsonb_agg(to_jsonb(e) order by e.nome)
      from (select id, nome, meta_turnover from empresas where pode_ler(id)) e
    ), '[]'::jsonb),
    'membros', coalesce((
      select jsonb_agg(to_jsonb(m))
      from (select empresa_id, papel, area_id from membros where usuario_id = auth.uid()) m
    ), '[]'::jsonb)
  )
$$;

revoke all on function public.meu_contexto() from public;
grant execute on function public.meu_contexto() to authenticated;
