-- Lista da equipe com e-mail, que mora em auth.users e não é legível pelo authenticated.
-- Só devolve gente dos escritórios de quem chama.
create function public.equipe_do_escritorio()
returns table (usuario_id uuid, nome text, email text, papel public.papel, desde timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select m.usuario_id, m.nome_exibicao, u.email::text, m.papel, m.criado_em
  from public.membro m
  join auth.users u on u.id = m.usuario_id
  where m.escritorio_id in (select privado.escritorios_do_usuario())
  order by m.criado_em, m.usuario_id;
$$;

revoke all on function public.equipe_do_escritorio() from public, anon;
grant execute on function public.equipe_do_escritorio() to authenticated;
