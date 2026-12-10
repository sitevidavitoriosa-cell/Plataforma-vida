-- 0047: ordem das camas e textos editados (etiqueta de cama e crachá).
-- ordem = número da linha na planilha do quarto (1 = cama de cima, 2 = de baixo...). Vagas livres deixam "buraco" na numeração.
alter table public.quarto_ocupantes add column if not exists ordem int;

create table if not exists public.textos_ajustados (
  encontrista_id uuid not null references public.encontristas(id) on delete cascade,
  tipo text not null check (tipo in ('cama','cracha')),
  texto text not null,
  atualizado_em timestamptz not null default now(),
  primary key (encontrista_id, tipo)
);
alter table public.textos_ajustados enable row level security;  -- sem políticas: só pelas funções abaixo

create or replace function public.pode_textos(p_edicao uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.pode_secretaria() or public.tem_perfil(array['admin']) or public.pode_edicao(p_edicao)
$$;
revoke all on function public.pode_textos(uuid) from public, anon;
grant execute on function public.pode_textos(uuid) to authenticated;

create or replace function public.textos_ajustados_edicao(p_edicao uuid, p_tipo text)
returns table (encontrista_id uuid, texto text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.pode_textos(p_edicao) then raise exception 'sem_permissao'; end if;
  return query select t.encontrista_id, t.texto from public.textos_ajustados t
    join public.encontristas e on e.id = t.encontrista_id where e.edicao_id = p_edicao and t.tipo = p_tipo;
end $$;

-- texto vazio = volta ao nome automático
create or replace function public.salvar_texto_ajustado(p_id uuid, p_tipo text, p_texto text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_ed uuid; v text := left(regexp_replace(btrim(coalesce(p_texto, '')), '\s+', ' ', 'g'), 120);
begin
  select edicao_id into v_ed from public.encontristas where id = p_id;
  if v_ed is null then raise exception 'pessoa inexistente'; end if;
  if not public.pode_textos(v_ed) then raise exception 'sem_permissao'; end if;
  if p_tipo not in ('cama','cracha') then raise exception 'tipo inválido'; end if;
  if v = '' then delete from public.textos_ajustados where encontrista_id = p_id and tipo = p_tipo;
  else insert into public.textos_ajustados (encontrista_id, tipo, texto) values (p_id, p_tipo, v)
    on conflict (encontrista_id, tipo) do update set texto = excluded.texto, atualizado_em = now();
  end if;
end $$;
revoke all on function public.textos_ajustados_edicao(uuid, text), public.salvar_texto_ajustado(uuid, text, text) from public, anon;
grant execute on function public.textos_ajustados_edicao(uuid, text), public.salvar_texto_ajustado(uuid, text, text) to authenticated;

-- Um só texto por pessoa ('geral'): vale no crachá, na etiqueta de cama e nas demais listas.
alter table public.textos_ajustados drop constraint if exists textos_ajustados_tipo_check;
alter table public.textos_ajustados add constraint textos_ajustados_tipo_check check (tipo in ('geral','cama','cracha'));
create or replace function public.salvar_texto_ajustado(p_id uuid, p_tipo text, p_texto text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_ed uuid; v text := left(regexp_replace(btrim(coalesce(p_texto, '')), '\s+', ' ', 'g'), 120);
begin
  select edicao_id into v_ed from public.encontristas where id = p_id;
  if v_ed is null then raise exception 'pessoa inexistente'; end if;
  if not public.pode_textos(v_ed) then raise exception 'sem_permissao'; end if;
  if p_tipo not in ('geral','cama','cracha') then raise exception 'tipo inválido'; end if;
  if v = '' then delete from public.textos_ajustados where encontrista_id = p_id and tipo = p_tipo;
  else insert into public.textos_ajustados (encontrista_id, tipo, texto) values (p_id, p_tipo, v)
    on conflict (encontrista_id, tipo) do update set texto = excluded.texto, atualizado_em = now();
  end if;
end $$;
