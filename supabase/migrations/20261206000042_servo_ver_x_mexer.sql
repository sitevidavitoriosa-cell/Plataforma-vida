-- 0042: o banco passa a respeitar "Ver" x "Mexer" do servo. Leitura continua com tem_perfil (ver ∪ editar);
-- escrita usa tem_perfil_mexer (só a lista "editar" do servo). Perfis que não são servo não mudam.
create or replace function public.tem_perfil_mexer(perfis text[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.pessoas
    where user_id = (select auth.uid()) and ativo
      and (perfil = any(perfis)
        or (perfil = 'servo' and public.servo_perfis(jsonb_build_object('editar', coalesce(permissoes->'editar','[]'::jsonb))) && perfis)))
$$;
revoke all on function public.tem_perfil_mexer(text[]) from public, anon;
grant execute on function public.tem_perfil_mexer(text[]) to authenticated;

create or replace function public.pode_setor_mexer(s text)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.tem_perfil_mexer(array['admin','estoque'])
  or (s = 'Secretaria 1' and public.tem_perfil_mexer(array['secretaria1']))
  or (s = 'Saúde' and public.tem_perfil_mexer(array['saude']) and exists (select 1 from public.pessoas p where p.user_id = (select auth.uid()) and p.ativo and p.perfil = 'servo'))
  or exists (
    select 1 from public.pessoas p
    join public.equipe_membros m on m.pessoa_id = p.id
    join public.equipes e on e.id = m.equipe_id
    where p.user_id = (select auth.uid()) and p.ativo and s = any(e.setores))
$$;
revoke all on function public.pode_setor_mexer(text) from public, anon;
grant execute on function public.pode_setor_mexer(text) to authenticated;

-- funções de escrita passam a usar as versões "mexer"
do $$
declare r record; d text;
begin
  for r in select p.oid, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('eh_paiol','salvar_obs_saude','excluir_da_saude','definir_preco','confirmar_compra','pagar_aluguel') loop
    d := replace(pg_get_functiondef(r.oid), 'tem_perfil(', 'tem_perfil_mexer(');
    execute d;
  end loop;
  for r in select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('ajustar_estoque','salvar_volta','enviar_balanco') loop
    d := replace(pg_get_functiondef(r.oid), 'pode_setor(', 'pode_setor_mexer(');
    execute d;
  end loop;
end $$;

-- políticas de escrita
drop policy if exists itens_esc on public.itens;
create policy itens_esc on public.itens for all to authenticated using (public.pode_setor_mexer(setor)) with check (public.pode_setor_mexer(setor));
drop policy if exists mov_esc on public.movimentos;
create policy mov_esc on public.movimentos for all to authenticated
  using (public.pode_setor_mexer((select i.setor from public.itens i where i.id = movimentos.item_id)))
  with check (public.pode_setor_mexer((select i.setor from public.itens i where i.id = movimentos.item_id)));

drop policy if exists lanc_all on public.lancamentos;
create policy lanc_sel on public.lancamentos for select to authenticated using (public.tem_perfil(array['admin','coordenacao','financeiro']));
create policy lanc_esc on public.lancamentos for all to authenticated using (public.tem_perfil_mexer(array['admin','coordenacao','financeiro'])) with check (public.tem_perfil_mexer(array['admin','coordenacao','financeiro']));
drop policy if exists alugueis_all on public.alugueis;
create policy alugueis_sel on public.alugueis for select to authenticated using (public.tem_perfil(array['admin','coordenacao','financeiro']));
create policy alugueis_esc on public.alugueis for all to authenticated using (public.tem_perfil_mexer(array['admin','coordenacao','financeiro'])) with check (public.tem_perfil_mexer(array['admin','coordenacao','financeiro']));

drop policy if exists dec_all on public.decisoes;
create policy dec_sel on public.decisoes for select to authenticated using (public.tem_perfil(array['admin','coordenacao','decisoes']) or public.pode_edicao(edicao_id));
create policy dec_esc on public.decisoes for all to authenticated using (public.tem_perfil_mexer(array['admin','coordenacao','decisoes']) or public.pode_edicao(edicao_id)) with check (public.tem_perfil_mexer(array['admin','coordenacao','decisoes']) or public.pode_edicao(edicao_id));
drop policy if exists deccfg_all on public.decisoes_cfg;
create policy deccfg_sel on public.decisoes_cfg for select to authenticated using (public.tem_perfil(array['admin','coordenacao','decisoes']) or public.pode_edicao(edicao_id));
create policy deccfg_esc on public.decisoes_cfg for all to authenticated using (public.tem_perfil_mexer(array['admin','coordenacao','decisoes']) or public.pode_edicao(edicao_id)) with check (public.tem_perfil_mexer(array['admin','coordenacao','decisoes']) or public.pode_edicao(edicao_id));
drop policy if exists links_all on public.registro_links;
create policy links_sel on public.registro_links for select to authenticated using (public.tem_perfil(array['admin','coordenacao','decisoes']) or public.pode_edicao(edicao_id));
create policy links_esc on public.registro_links for all to authenticated using (public.tem_perfil_mexer(array['admin','coordenacao','decisoes']) or public.pode_edicao(edicao_id)) with check (public.tem_perfil_mexer(array['admin','coordenacao','decisoes']) or public.pode_edicao(edicao_id));
