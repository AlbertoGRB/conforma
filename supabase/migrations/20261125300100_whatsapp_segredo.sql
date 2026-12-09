-- Spec 016: o segredo da instância da Evolution de cada escritório mora no Supabase Vault, nunca em coluna aberta.
-- Guardamos um JSON com o token da instância e o segredo que o webhook confere. Só o service_role chama.

create function public.whatsapp_guardar_segredo(escritorio uuid, segredo text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  atual uuid;
  novo uuid;
begin
  select w.segredo_id into atual
    from public.whatsapp_escritorio w where w.escritorio_id = escritorio for update;
  if not found then
    raise exception 'instância inexistente' using errcode = 'P0002';
  end if;
  if atual is not null then
    perform vault.update_secret(atual, segredo);
    return atual;
  end if;
  novo := vault.create_secret(segredo, 'whatsapp:' || escritorio::text, 'Segredo da instância da Evolution');
  update public.whatsapp_escritorio set segredo_id = novo where escritorio_id = escritorio;
  return novo;
end;
$$;

create function public.whatsapp_ler_segredo(nome_da_instancia text)
returns table (escritorio_id uuid, segredo text)
language sql
stable
security definer
set search_path = ''
as $$
  select w.escritorio_id, d.decrypted_secret
  from public.whatsapp_escritorio w
  join vault.decrypted_secrets d on d.id = w.segredo_id
  where w.instancia = nome_da_instancia;
$$;

create function public.whatsapp_apagar_segredo(escritorio uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  atual uuid;
begin
  select w.segredo_id into atual from public.whatsapp_escritorio w where w.escritorio_id = escritorio for update;
  if atual is null then
    return;
  end if;
  update public.whatsapp_escritorio set segredo_id = null where escritorio_id = escritorio;
  delete from vault.secrets where id = atual;
end;
$$;

revoke all on function public.whatsapp_guardar_segredo(uuid, text) from public, anon, authenticated;
revoke all on function public.whatsapp_ler_segredo(text) from public, anon, authenticated;
revoke all on function public.whatsapp_apagar_segredo(uuid) from public, anon, authenticated;
grant execute on function public.whatsapp_guardar_segredo(uuid, text) to service_role;
grant execute on function public.whatsapp_ler_segredo(text) to service_role;
grant execute on function public.whatsapp_apagar_segredo(uuid) to service_role;
