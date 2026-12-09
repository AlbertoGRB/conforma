-- As duas funções que mudam estado crítico: security definer, search_path vazio,
-- sem execute para public/anon e concedida só a quem precisa.

-- Cria o escritório e põe quem chamou como dono. O CNPJ chega em maiúsculas e sem máscara.
create function public.criar_escritorio(cnpj text, nome text, nome_exibicao text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  usuario uuid := (select auth.uid());
  cnpj_normalizado text := upper(btrim(cnpj));
  novo_id uuid;
begin
  if usuario is null then
    raise exception 'sem_sessao' using errcode = '28000';
  end if;
  if not privado.cnpj_valido(cnpj_normalizado) then
    raise exception 'cnpj_invalido' using errcode = '22023';
  end if;
  if nome is null or length(btrim(nome)) = 0 or nome_exibicao is null or length(btrim(nome_exibicao)) = 0 then
    raise exception 'nome_obrigatorio' using errcode = '22023';
  end if;

  -- CNPJ repetido estoura unique_violation (23505), que a API traduz em DUPLICADO
  insert into public.escritorio (cnpj, nome)
  values (cnpj_normalizado, btrim(nome))
  returning id into novo_id;

  insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao)
  values (novo_id, usuario, 'dono', btrim(nome_exibicao));

  return novo_id;
end;
$$;

revoke all on function public.criar_escritorio(text, text, text) from public, anon;
grant execute on function public.criar_escritorio(text, text, text) to authenticated;

-- O token_hash é o SHA-256 em hexadecimal minúsculo do token que foi enviado por e-mail.
-- A resposta é a mesma para token inexistente, vencido, cancelado, usado ou de outro e-mail,
-- para ninguém descobrir quais convites existem.
create function public.aceitar_convite(token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  usuario uuid := (select auth.uid());
  conta record;
  alvo public.convite;
begin
  if usuario is null then
    raise exception 'sem_sessao' using errcode = '28000';
  end if;

  select u.email, u.email_confirmed_at, coalesce(u.raw_user_meta_data ->> 'nome', '') as nome
    into conta
    from auth.users u where u.id = usuario;

  select * into alvo
    from public.convite c
    where c.token_hash = encode(sha256(convert_to(coalesce(token, ''), 'UTF8')), 'hex')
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
    where m.escritorio_id = alvo.escritorio_id and m.usuario_id = usuario
  ) then
    raise exception 'ja_e_membro' using errcode = '23505';
  end if;

  insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao)
  values (
    alvo.escritorio_id,
    usuario,
    alvo.papel,
    coalesce(nullif(btrim(conta.nome), ''), split_part(conta.email, '@', 1))
  );

  update public.convite set aceito_em = now() where id = alvo.id;

  return alvo.escritorio_id;
end;
$$;

revoke all on function public.aceitar_convite(text) from public, anon;
grant execute on function public.aceitar_convite(text) to authenticated;
