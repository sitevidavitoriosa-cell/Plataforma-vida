-- 0048: excluir definitivamente uma pessoa cadastrada por engano (ex.: servo que entrou como encontrista).
-- A exclusão leva junto saúde, ficha espiritual, quarto, check-in, foto e nome ajustado (on delete cascade).
-- O código da inscrição fica anotado em encontristas_excluidos: se a planilha for importada de novo, a pessoa NÃO volta.
create table if not exists public.encontristas_excluidos (
  edicao_id uuid not null references public.edicoes(id) on delete cascade,
  cod text not null,
  nome text,
  excluido_em timestamptz not null default now(),
  primary key (edicao_id, cod)
);
alter table public.encontristas_excluidos enable row level security;  -- sem políticas: só pelas funções

create or replace function public.excluir_encontrista(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare e record;
begin
  select id, edicao_id, cod, nome into e from public.encontristas where id = p_id;
  if e.id is null then raise exception 'pessoa inexistente'; end if;
  if not public.pode_edicao(e.edicao_id) then raise exception 'sem permissão'; end if;
  insert into public.encontristas_excluidos (edicao_id, cod, nome) values (e.edicao_id, e.cod, e.nome)
    on conflict (edicao_id, cod) do nothing;
  delete from public.encontristas where id = p_id;
end $$;
revoke all on function public.excluir_encontrista(uuid) from public, anon;
grant execute on function public.excluir_encontrista(uuid) to authenticated;

-- a importação pula quem foi excluído
do $m$
declare d text;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p where p.proname = 'importar_encontristas' and p.prokind = 'f';
  if d not like '%encontristas_excluidos%' then
    d := replace(d, E'    select exists (select 1 from public.encontristas where edicao_id = p_edicao and cod = it->>''cod'') into v_existia;',
      E'    if exists (select 1 from public.encontristas_excluidos x where x.edicao_id = p_edicao and x.cod = it->>''cod'') then continue; end if;\n    select exists (select 1 from public.encontristas where edicao_id = p_edicao and cod = it->>''cod'') into v_existia;');
    if d not like '%encontristas_excluidos%' then raise exception 'não achei o ponto para alterar a importação'; end if;
    execute d;
  end if;
end $m$;
