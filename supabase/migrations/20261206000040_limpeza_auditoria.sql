-- Auditoria geral: remove a função pública dos links antigos por quarto (todos desligados; o link único da edição a substituiu) e cobre chaves estrangeiras sem índice.
drop function if exists public.quarto_info(text);
create index if not exists alugueis_item_idx on public.alugueis (item_id);
create index if not exists alugueis_lancamento_idx on public.alugueis (lancamento_id);
create index if not exists envios_conferido_por_idx on public.envios (conferido_por);
create index if not exists envios_informado_por_idx on public.envios (informado_por);
create index if not exists lancamentos_item_idx on public.lancamentos (item_id);
create index if not exists pessoa_edicoes_edicao_idx on public.pessoa_edicoes (edicao_id);
create index if not exists registro_links_criado_por_idx on public.registro_links (criado_por);
