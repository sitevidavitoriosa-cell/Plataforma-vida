-- Localizar encontrista sem depender de quarto: o link dos quartos também lista quem está sem quarto; Decisões aceita qualquer encontrista que não seja equipe (ex.: Desconto Pipoca).
create or replace function public.link_info(p_token text) returns json
language plpgsql stable security definer set search_path = '' as $$
declare v_l public.registro_links;
begin
  select * into v_l from public.registro_links where token = p_token and ativo;
  if v_l.token is null then return json_build_object('ok', false); end if;
  return json_build_object('ok', true,
    'edicao', (select nome from public.edicoes where id = v_l.edicao_id),
    'botoes', coalesce((select jsonb_agg(b) from public.decisoes_cfg c, jsonb_array_elements(c.botoes) b
                        where c.edicao_id = v_l.edicao_id and coalesce((b->>'arq')::boolean, false) = false), '[]'::jsonb),
    'pessoas', coalesce((select json_agg(json_build_object('id', e.id, 'nome', e.nome, 'cod', e.cod) order by e.nome)
      from public.encontristas e where e.edicao_id = v_l.edicao_id and not e.cancelada
        and coalesce(e.categoria,'') !~* '(equipe|servo)'), '[]'::json),
    'marcadas', coalesce((select json_agg(json_build_object('p', d.encontrista_id, 'b', d.botao))
      from public.decisoes d where d.edicao_id = v_l.edicao_id), '[]'::json));
end $$;


create or replace function public.registrar_decisao(p_token text, p_pessoa uuid, p_botao text, p_marcar boolean, p_por text default null)
returns json language plpgsql security definer set search_path = '' as $$
declare v_l public.registro_links;
begin
  select * into v_l from public.registro_links where token = p_token and ativo;
  if v_l.token is null then return json_build_object('ok', false, 'erro', 'link_invalido'); end if;
  if p_botao is null or length(p_botao) > 60 then return json_build_object('ok', false, 'erro', 'botao_invalido'); end if;
  if not exists (select 1 from public.encontristas where id = p_pessoa and edicao_id = v_l.edicao_id
                 and coalesce(categoria,'') !~* '(equipe|servo)') then
    return json_build_object('ok', false, 'erro', 'pessoa_invalida'); end if;
  if p_marcar then
    insert into public.decisoes (edicao_id, encontrista_id, botao, por) values (v_l.edicao_id, p_pessoa, p_botao, left(p_por, 60))
    on conflict do nothing;
  else
    delete from public.decisoes where edicao_id = v_l.edicao_id and encontrista_id = p_pessoa and botao = p_botao;
  end if;
  return json_build_object('ok', true);
end $$;

create or replace function public.quartos_edicao_info(p_token text) returns json
language plpgsql stable security definer set search_path = '' as $$
declare v_t public.quartos_link_edicao;
begin
  select * into v_t from public.quartos_link_edicao where token = p_token and ativo;
  if v_t.token is null then return json_build_object('ok', false); end if;
  return json_build_object('ok', true,
    'edicao', (select nome from public.edicoes where id = v_t.edicao_id),
    'sem_quarto', coalesce((select json_agg(json_build_object(
          'id', e.id, 'nome', e.nome, 'idade', e.idade, 'sexo', e.sexo, 'estado_civil', e.estado_civil,
          'bairro', e.bairro, 'municipio', e.municipio,
          'batizado', sp.batizado, 'igreja', sp.igreja, 'em_celula', sp.em_celula, 'celula', sp.celula,
          'lider_celula', sp.lider_celula, 'discipulado', sp.discipulado, 'rede', sp.rede,
          'tem_necessidade', coalesce(sa.tem_necessidade, false), 'necessidade', sa.necessidade,
          'obs_saude', sa.observacao, 'contatos', coalesce(sa.contatos, '{}'::text[])
        ) order by e.nome)
        from public.encontristas e
        left join public.encontrista_espiritual sp on sp.encontrista_id = e.id
        left join public.encontrista_saude sa on sa.encontrista_id = e.id
        where e.edicao_id = v_t.edicao_id and not e.cancelada and coalesce(e.categoria,'') !~* '(equipe|servo)'
          and not exists (select 1 from public.quarto_ocupantes o where o.encontrista_id = e.id)), '[]'::json),
    'quartos', coalesce((select json_agg(json_build_object(
      'id', q.id, 'nome', q.nome, 'sexo', q.sexo, 'capacidade', q.capacidade,
      'anjos', coalesce((select json_agg(a.nome order by a.nome) from public.quarto_anjos qa join public.encontristas a on a.id = qa.encontrista_id where qa.quarto_id = q.id), '[]'::json),
      'pessoas', coalesce((select json_agg(json_build_object(
          'id', e.id, 'nome', e.nome, 'idade', e.idade, 'sexo', e.sexo, 'estado_civil', e.estado_civil,
          'bairro', e.bairro, 'municipio', e.municipio,
          'batizado', sp.batizado, 'igreja', sp.igreja, 'em_celula', sp.em_celula, 'celula', sp.celula,
          'lider_celula', sp.lider_celula, 'discipulado', sp.discipulado, 'rede', sp.rede,
          'tem_necessidade', coalesce(sa.tem_necessidade, false), 'necessidade', sa.necessidade,
          'obs_saude', sa.observacao, 'contatos', coalesce(sa.contatos, '{}'::text[])
        ) order by e.nome)
        from public.quarto_ocupantes o
        join public.encontristas e on e.id = o.encontrista_id
        left join public.encontrista_espiritual sp on sp.encontrista_id = e.id
        left join public.encontrista_saude sa on sa.encontrista_id = e.id
        where o.quarto_id = q.id and not e.cancelada), '[]'::json)
    ) order by q.nome) from public.quartos q where q.edicao_id = v_t.edicao_id), '[]'::json));
end $$;
grant execute on function public.quartos_edicao_info(text) to anon, authenticated;
