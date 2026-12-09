-- 0045: o check-in mostra o telefone da pessoa (ligar / WhatsApp quando demora a chegar).
create or replace function public.checkin_info(p_edicao uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.pode_checkin(p_edicao) then raise exception 'sem_permissao'; end if;
  return json_build_object(
    'ativo', (select checkin_ativo from public.edicoes where id = p_edicao),
    'itens', coalesce((select json_agg(json_build_object(
        'id', e.id, 'nome', e.nome, 'categoria', e.categoria, 'sexo', e.sexo, 'fone', e.fone,
        'quarto', (select string_agg(q.nome, ', ' order by q.nome) from public.quarto_ocupantes o join public.quartos q on q.id = o.quarto_id where o.encontrista_id = e.id),
        'chegou_em', c.chegou_em, 'por', c.por) order by e.nome)
      from public.encontristas e left join public.checkins c on c.encontrista_id = e.id
      where e.edicao_id = p_edicao and not e.cancelada), '[]'::json));
end $$;
