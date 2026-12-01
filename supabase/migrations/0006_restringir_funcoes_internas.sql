-- Funções internas (chamadas só por gatilhos) não devem ser executáveis pela API
revoke all on function public.criar_etapas_padrao(uuid) from public, anon, authenticated;
revoke all on function public.criar_modelo_padrao(uuid) from public, anon, authenticated;
revoke all on function public.anonimizar_candidatos_antigos() from public, anon, authenticated;
revoke all on function public.criar_perfil() from public, anon, authenticated;
revoke all on function public.trg_empresa_etapas() from public, anon, authenticated;
revoke all on function public.trg_empresa_modelo() from public, anon, authenticated;
revoke all on function public.trg_vaga_historico() from public, anon, authenticated;
