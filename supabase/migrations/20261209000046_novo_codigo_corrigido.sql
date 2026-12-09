-- 0046: "Reenviar convite / Nova senha (código)" sempre falhava: novo_codigo usava gen_random_bytes (pgcrypto, schema extensions)
-- com search_path vazio. Passa a usar gen_random_uuid (nativo do Postgres).
create or replace function public.novo_codigo(p_pessoa uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v text;
begin
  if not public.tem_perfil(array['admin']) then raise exception 'sem_permissao'; end if;
  v := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  update public.pessoas set codigo = v, codigo_expira = now() + interval '14 days', tentativas = 0 where id = p_pessoa;
  return v;
end $$;
