-- Convite com cadastro: quem ainda não tem conta cria o acesso pelo próprio link do convite.
-- O link chegou na caixa de e-mail da pessoa, então já prova o e-mail: o servidor cria a conta
-- confirmada e aceita o convite em seguida. O link continua valendo uma vez só, até expira_em.

-- O miolo do aceite, com a conta explícita. aceitar_convite (sessão) e o cadastro pelo convite
-- (servidor) passam por aqui e recusam do mesmo jeito.
create function privado.aceitar_convite_para(p_token text, p_usuario uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  conta record;
  alvo public.convite;
begin
  select u.email, u.email_confirmed_at, coalesce(u.raw_user_meta_data ->> 'nome', '') as nome
    into conta
    from auth.users u where u.id = p_usuario;

  select * into alvo
    from public.convite c
    where c.token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
    for update;

  if not found
     or conta.email is null
     or conta.email_confirmed_at is null
     or alvo.aceito_em is not null
     or alvo.cancelado_em is not null
     or alvo.expira_em <= now()
     -- com search_path vazio o operador do citext não é achado; comparar em minúsculas é o mesmo efeito
     or lower(alvo.email::text) <> lower(conta.email) then
    raise exception 'convite_invalido' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.membro m
    where m.escritorio_id = alvo.escritorio_id and m.usuario_id = p_usuario
  ) then
    raise exception 'ja_e_membro' using errcode = '23505';
  end if;

  insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao)
  values (
    alvo.escritorio_id,
    p_usuario,
    alvo.papel,
    coalesce(nullif(btrim(conta.nome), ''), split_part(conta.email, '@', 1))
  );

  update public.convite set aceito_em = now() where id = alvo.id;

  return alvo.escritorio_id;
end;
$$;

revoke all on function privado.aceitar_convite_para(text, uuid) from public, anon, authenticated;

-- Mesmo contrato de antes (sessão obrigatória); create or replace mantém dono, grants e comentário.
create or replace function public.aceitar_convite(token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'sem_sessao' using errcode = '28000';
  end if;
  return privado.aceitar_convite_para(token, (select auth.uid()));
end;
$$;

-- O que a tela do convite precisa mostrar antes do cadastro. Convite vencido, usado, cancelado ou
-- token errado não devolve nada: quem erra o token não aprende o motivo.
create function public.convite_para_cadastro(p_token text)
returns table (
  escritorio_nome text,
  email extensions.citext,
  papel public.papel,
  expira_em timestamptz,
  tem_conta boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    e.nome,
    c.email,
    c.papel,
    c.expira_em,
    exists (select 1 from auth.users u where lower(u.email) = lower(c.email::text))
  from public.convite c
  join public.escritorio e on e.id = c.escritorio_id
  where c.token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
    and c.aceito_em is null
    and c.cancelado_em is null
    and c.expira_em > now();
$$;

revoke all on function public.convite_para_cadastro(text) from public, anon, authenticated;
grant execute on function public.convite_para_cadastro(text) to service_role;

-- O servidor acabou de criar a conta com o e-mail do convite e aceita por ela.
create function public.aceitar_convite_da_conta_nova(p_token text, p_usuario uuid)
returns uuid
language sql
security definer
set search_path = ''
as $$ select privado.aceitar_convite_para(p_token, p_usuario); $$;

revoke all on function public.aceitar_convite_da_conta_nova(text, uuid) from public, anon, authenticated;
grant execute on function public.aceitar_convite_da_conta_nova(text, uuid) to service_role;
