-- 0044: check-in da chegada. Liga/desliga por edição; marca quem chegou, com hora e quem marcou.
alter table public.edicoes add column if not exists checkin_ativo boolean not null default false;

create table if not exists public.checkins (
  encontrista_id uuid primary key references public.encontristas(id) on delete cascade,
  edicao_id uuid not null references public.edicoes(id) on delete cascade,
  chegou_em timestamptz not null default now(),
  por text
);
create index if not exists checkins_edicao_idx on public.checkins (edicao_id);
alter table public.checkins enable row level security;  -- sem políticas: só pelas funções abaixo

create or replace function public.pode_checkin(p_edicao uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.pode_secretaria() or public.tem_perfil(array['admin']) or public.pode_edicao(p_edicao)
$$;
revoke all on function public.pode_checkin(uuid) from public, anon;
grant execute on function public.pode_checkin(uuid) to authenticated;

create or replace function public.checkin_info(p_edicao uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.pode_checkin(p_edicao) then raise exception 'sem_permissao'; end if;
  return json_build_object(
    'ativo', (select checkin_ativo from public.edicoes where id = p_edicao),
    'itens', coalesce((select json_agg(json_build_object(
        'id', e.id, 'nome', e.nome, 'categoria', e.categoria, 'sexo', e.sexo,
        'quarto', (select string_agg(q.nome, ', ' order by q.nome) from public.quarto_ocupantes o join public.quartos q on q.id = o.quarto_id where o.encontrista_id = e.id),
        'chegou_em', c.chegou_em, 'por', c.por) order by e.nome)
      from public.encontristas e left join public.checkins c on c.encontrista_id = e.id
      where e.edicao_id = p_edicao and not e.cancelada), '[]'::json));
end $$;

create or replace function public.marcar_checkin(p_id uuid, p_chegou boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_ed uuid; v_ativo boolean; v_nome text;
begin
  select edicao_id into v_ed from public.encontristas where id = p_id;
  if v_ed is null then raise exception 'pessoa inexistente'; end if;
  if not public.pode_checkin(v_ed) then raise exception 'sem_permissao'; end if;
  select checkin_ativo into v_ativo from public.edicoes where id = v_ed;
  if not coalesce(v_ativo, false) then raise exception 'checkin_desligado'; end if;
  if p_chegou then
    select nome into v_nome from public.pessoas where user_id = (select auth.uid());
    insert into public.checkins (encontrista_id, edicao_id, por) values (p_id, v_ed, left(coalesce(v_nome, ''), 60))
    on conflict (encontrista_id) do nothing;
  else
    delete from public.checkins where encontrista_id = p_id;
  end if;
end $$;

create or replace function public.ligar_checkin(p_edicao uuid, p_ativo boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (public.tem_perfil(array['admin']) or public.pode_edicao(p_edicao)) then raise exception 'sem_permissao'; end if;
  update public.edicoes set checkin_ativo = p_ativo where id = p_edicao;
end $$;
revoke all on function public.checkin_info(uuid), public.marcar_checkin(uuid, boolean), public.ligar_checkin(uuid, boolean) from public, anon;
grant execute on function public.checkin_info(uuid), public.marcar_checkin(uuid, boolean), public.ligar_checkin(uuid, boolean) to authenticated;
