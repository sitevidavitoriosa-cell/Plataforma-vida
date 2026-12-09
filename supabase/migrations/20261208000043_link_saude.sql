-- 0043: link próprio da Saúde (sem login): abre SOMENTE a lista de saúde da edição
-- (nome, idade, quarto, necessidade, observação e contatos de emergência). Sem perfil espiritual, endereço, e-mail ou telefone da ficha.
create table if not exists public.saude_link_edicao (
  token text primary key default encode(gen_random_bytes(18), 'hex'),
  edicao_id uuid not null references public.edicoes(id) on delete cascade,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);
create unique index if not exists saude_link_edicao_ativo on public.saude_link_edicao (edicao_id) where ativo;
alter table public.saude_link_edicao enable row level security;  -- sem políticas: só pelas funções abaixo
comment on table public.saude_link_edicao is 'Sem políticas de propósito: só é acessada pelas funções link_saude, renovar_link_saude, desligar_link_saude e saude_link_info.';

create or replace function public.pode_link_saude(p_edicao uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.tem_perfil(array['admin','saude']) or public.pode_edicao(p_edicao)
$$;
revoke all on function public.pode_link_saude(uuid) from public, anon;
grant execute on function public.pode_link_saude(uuid) to authenticated;

create or replace function public.link_saude(p_edicao uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v text;
begin
  if not public.pode_link_saude(p_edicao) then raise exception 'sem_permissao'; end if;
  select token into v from public.saude_link_edicao where edicao_id = p_edicao and ativo;
  if v is null then insert into public.saude_link_edicao (edicao_id) values (p_edicao) returning token into v; end if;
  return v;
end $$;
create or replace function public.renovar_link_saude(p_edicao uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v text;
begin
  if not public.pode_link_saude(p_edicao) then raise exception 'sem_permissao'; end if;
  update public.saude_link_edicao set ativo = false where edicao_id = p_edicao and ativo;
  insert into public.saude_link_edicao (edicao_id) values (p_edicao) returning token into v;
  return v;
end $$;
create or replace function public.desligar_link_saude(p_edicao uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.pode_link_saude(p_edicao) then raise exception 'sem_permissao'; end if;
  update public.saude_link_edicao set ativo = false where edicao_id = p_edicao and ativo;
end $$;
revoke all on function public.link_saude(uuid), public.renovar_link_saude(uuid), public.desligar_link_saude(uuid) from public, anon;
grant execute on function public.link_saude(uuid), public.renovar_link_saude(uuid), public.desligar_link_saude(uuid) to authenticated;

-- página pública: só a lista de saúde
create or replace function public.saude_link_info(p_token text) returns json
language plpgsql stable security definer set search_path = '' as $$
declare v_t public.saude_link_edicao;
begin
  select * into v_t from public.saude_link_edicao where token = p_token and ativo;
  if v_t.token is null then return json_build_object('ok', false); end if;
  return json_build_object('ok', true,
    'edicao', (select nome from public.edicoes where id = v_t.edicao_id),
    'pessoas', coalesce((select json_agg(json_build_object(
        'id', e.id, 'nome', e.nome, 'idade', e.idade, 'necessidade', s.necessidade,
        'observacao', s.observacao, 'contatos', coalesce(s.contatos, '{}'::text[]),
        'quarto', (select string_agg(q.nome, ', ' order by q.nome) from public.quarto_ocupantes o join public.quartos q on q.id = o.quarto_id where o.encontrista_id = e.id)
      ) order by e.nome)
      from public.encontristas e join public.encontrista_saude s on s.encontrista_id = e.id
      where e.edicao_id = v_t.edicao_id and not e.cancelada and s.tem_necessidade and not s.oculto), '[]'::json));
end $$;
grant execute on function public.saude_link_info(text) to anon, authenticated;
