-- Autorização: o escritório da pessoa vem da tabela membro, nunca de claim do JWT.

create function privado.escritorios_do_usuario()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.escritorio_id from public.membro m where m.usuario_id = (select auth.uid());
$$;

create function privado.tem_papel(escritorio uuid, papeis public.papel[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.membro m
    where m.escritorio_id = escritorio
      and m.usuario_id = (select auth.uid())
      and m.papel = any (papeis)
  );
$$;

revoke all on function privado.escritorios_do_usuario() from public, anon;
revoke all on function privado.tem_papel(uuid, public.papel[]) from public, anon;
grant execute on function privado.escritorios_do_usuario() to authenticated, service_role;
grant execute on function privado.tem_papel(uuid, public.papel[]) to authenticated, service_role;

-- O escritório nunca fica sem dono. O bloqueio na linha do escritório serializa duas trocas simultâneas.
create function privado.proteger_ultimo_dono()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  resultado public.membro := case when tg_op = 'DELETE' then old else new end;
begin
  if old.papel <> 'dono' or (tg_op = 'UPDATE' and new.papel = 'dono') then
    return resultado;
  end if;

  -- escritório já apagado (cascata): não há o que proteger
  perform 1 from public.escritorio e where e.id = old.escritorio_id for update;
  if not found then
    return resultado;
  end if;

  if not exists (
    select 1 from public.membro m
    where m.escritorio_id = old.escritorio_id
      and m.papel = 'dono'
      and m.usuario_id <> old.usuario_id
  ) then
    raise exception 'ultimo_dono' using errcode = 'P0001',
      detail = 'O escritório precisa de pelo menos um dono.';
  end if;
  return resultado;
end;
$$;

revoke all on function privado.proteger_ultimo_dono() from public, anon, authenticated;

create trigger membro_ultimo_dono before update of papel or delete on public.membro
  for each row execute function privado.proteger_ultimo_dono();

-- Grants: RLS diz quais linhas, GRANT diz se pode. anon não recebe nada.
revoke all on public.escritorio, public.membro, public.convite, public.cliente,
  public.contato_cliente, public.aceite_termos, public.evento_auditoria, public.cache_cnpj
  from anon, authenticated;

alter table public.escritorio enable row level security;
alter table public.membro enable row level security;
alter table public.convite enable row level security;
alter table public.cliente enable row level security;
alter table public.contato_cliente enable row level security;
alter table public.aceite_termos enable row level security;
alter table public.evento_auditoria enable row level security;
alter table public.cache_cnpj enable row level security;

-- escritorio: criar só por criar_escritorio; apagar só pelo servidor
grant select on public.escritorio to authenticated;
grant update (nome, nome_fantasia, logo_caminho, cor_marca, email_contato) on public.escritorio to authenticated;

create policy escritorio_select on public.escritorio for select to authenticated
  using (id in (select privado.escritorios_do_usuario()));
create policy escritorio_update on public.escritorio for update to authenticated
  using (privado.tem_papel(id, array['dono']::public.papel[]))
  with check (privado.tem_papel(id, array['dono']::public.papel[]));

-- membro: entrar só por criar_escritorio e aceitar_convite
grant select on public.membro to authenticated;
grant update (papel, nome_exibicao) on public.membro to authenticated;
grant delete on public.membro to authenticated;

create policy membro_select on public.membro for select to authenticated
  using (escritorio_id in (select privado.escritorios_do_usuario()));
create policy membro_update on public.membro for update to authenticated
  using (privado.tem_papel(escritorio_id, array['dono']::public.papel[]))
  with check (privado.tem_papel(escritorio_id, array['dono']::public.papel[]));
create policy membro_delete on public.membro for delete to authenticated
  using (privado.tem_papel(escritorio_id, array['dono']::public.papel[]));

-- convite: só o dono vê e mexe; o hash do token nunca volta para a tela
grant select (id, escritorio_id, email, papel, expira_em, aceito_em, cancelado_em, criado_por, criado_em)
  on public.convite to authenticated;
grant insert (escritorio_id, email, papel, token_hash, expira_em, criado_por) on public.convite to authenticated;
grant update (token_hash, expira_em, cancelado_em) on public.convite to authenticated;

create policy convite_select on public.convite for select to authenticated
  using (privado.tem_papel(escritorio_id, array['dono']::public.papel[]));
create policy convite_insert on public.convite for insert to authenticated
  with check (
    privado.tem_papel(escritorio_id, array['dono']::public.papel[])
    and criado_por = (select auth.uid())
  );
create policy convite_update on public.convite for update to authenticated
  using (privado.tem_papel(escritorio_id, array['dono']::public.papel[]) and aceito_em is null)
  with check (privado.tem_papel(escritorio_id, array['dono']::public.papel[]) and aceito_em is null);

-- cliente: dono e analista escrevem; só o dono exclui
grant select on public.cliente to authenticated;
grant insert (escritorio_id, cnpj, razao_social, nome_fantasia, regime, uf, municipio_ibge,
  situacao_cadastral, situacao, responsavel_id, origem) on public.cliente to authenticated;
grant update (razao_social, nome_fantasia, regime, uf, municipio_ibge, situacao_cadastral,
  situacao, responsavel_id) on public.cliente to authenticated;
grant delete on public.cliente to authenticated;

create policy cliente_select on public.cliente for select to authenticated
  using (escritorio_id in (select privado.escritorios_do_usuario()));
create policy cliente_insert on public.cliente for insert to authenticated
  with check (privado.tem_papel(escritorio_id, array['dono', 'analista']::public.papel[]));
create policy cliente_update on public.cliente for update to authenticated
  using (privado.tem_papel(escritorio_id, array['dono', 'analista']::public.papel[]))
  with check (privado.tem_papel(escritorio_id, array['dono', 'analista']::public.papel[]));
create policy cliente_delete on public.cliente for delete to authenticated
  using (privado.tem_papel(escritorio_id, array['dono']::public.papel[]));

-- contato_cliente: dono e analista escrevem e apagam
grant select on public.contato_cliente to authenticated;
grant insert (escritorio_id, cliente_id, nome, cargo, telefone, email, canal_preferido, recebe_avisos)
  on public.contato_cliente to authenticated;
grant update (nome, cargo, telefone, email, canal_preferido, recebe_avisos)
  on public.contato_cliente to authenticated;
grant delete on public.contato_cliente to authenticated;

create policy contato_select on public.contato_cliente for select to authenticated
  using (escritorio_id in (select privado.escritorios_do_usuario()));
create policy contato_insert on public.contato_cliente for insert to authenticated
  with check (privado.tem_papel(escritorio_id, array['dono', 'analista']::public.papel[]));
create policy contato_update on public.contato_cliente for update to authenticated
  using (privado.tem_papel(escritorio_id, array['dono', 'analista']::public.papel[]))
  with check (privado.tem_papel(escritorio_id, array['dono', 'analista']::public.papel[]));
create policy contato_delete on public.contato_cliente for delete to authenticated
  using (privado.tem_papel(escritorio_id, array['dono', 'analista']::public.papel[]));

-- aceite_termos: o dono aceita em nome do escritório; ninguém altera nem apaga
grant select on public.aceite_termos to authenticated;
grant insert (escritorio_id, usuario_id, documento, versao) on public.aceite_termos to authenticated;

create policy aceite_select on public.aceite_termos for select to authenticated
  using (escritorio_id in (select privado.escritorios_do_usuario()));
create policy aceite_insert on public.aceite_termos for insert to authenticated
  with check (
    privado.tem_papel(escritorio_id, array['dono']::public.papel[])
    and usuario_id = (select auth.uid())
  );

-- evento_auditoria: o dono lê; quem grava é o gatilho. Só inclusão, até para o service_role.
grant select on public.evento_auditoria to authenticated;
revoke update, delete, truncate on public.evento_auditoria from service_role;

create policy evento_select on public.evento_auditoria for select to authenticated
  using (privado.tem_papel(escritorio_id, array['dono']::public.papel[]));

-- cache_cnpj: RLS ligada e nenhuma política de propósito. Só o service_role (ignora RLS) acessa.
