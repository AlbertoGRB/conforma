-- Trilha de auditoria por gatilho. Grava só IDs e nomes de coluna alterada, nunca valor de campo.

create function privado.auditar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  linha jsonb := to_jsonb(coalesce(new, old));
  antes jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) end;
  depois jsonb := case when tg_op = 'UPDATE' then to_jsonb(new) end;
  campos jsonb := '[]';
  escritorio uuid;
  acao text;
  alvo uuid;
  detalhes jsonb := '{}';
begin
  if tg_op = 'UPDATE' then
    select coalesce(jsonb_agg(d.key order by d.key), '[]') into campos
      from jsonb_each(depois) d
      where d.value is distinct from antes -> d.key
        and d.key not in ('atualizado_em');
    if campos = '[]' then
      return new;
    end if;
    detalhes := jsonb_build_object('campos', campos);
  end if;

  escritorio := case tg_table_name
    when 'escritorio' then (linha ->> 'id')::uuid
    else (linha ->> 'escritorio_id')::uuid
  end;
  alvo := case tg_table_name
    when 'membro' then (linha ->> 'usuario_id')::uuid
    when 'aceite_termos' then (linha ->> 'id')::uuid
    else (linha ->> 'id')::uuid
  end;

  acao := case
    when tg_table_name = 'escritorio' and tg_op = 'INSERT' then 'escritorio.criado'
    when tg_table_name = 'escritorio' and tg_op = 'UPDATE' then 'escritorio.alterado'
    when tg_table_name = 'aceite_termos' then 'termos.aceitos'
    when tg_table_name = 'convite' and tg_op = 'INSERT' then 'convite.criado'
    when tg_table_name = 'convite' and tg_op = 'UPDATE' and antes ->> 'cancelado_em' is null and depois ->> 'cancelado_em' is not null then 'convite.cancelado'
    when tg_table_name = 'convite' and tg_op = 'UPDATE' and antes ->> 'aceito_em' is null and depois ->> 'aceito_em' is not null then 'convite.aceito'
    when tg_table_name = 'membro' and tg_op = 'UPDATE' and campos ? 'papel' then 'membro.papel_alterado'
    when tg_table_name = 'membro' and tg_op = 'DELETE' then 'membro.removido'
    when tg_table_name = 'cliente' and tg_op = 'INSERT' then 'cliente.criado'
    when tg_table_name = 'cliente' and tg_op = 'UPDATE' and antes ->> 'situacao' <> 'arquivado' and depois ->> 'situacao' = 'arquivado' then 'cliente.arquivado'
    when tg_table_name = 'cliente' and tg_op = 'UPDATE' then 'cliente.alterado'
    when tg_table_name = 'cliente' and tg_op = 'DELETE' then 'cliente.excluido'
    when tg_table_name = 'contato_cliente' and tg_op = 'INSERT' then 'contato.criado'
    when tg_table_name = 'contato_cliente' and tg_op = 'UPDATE' then 'contato.alterado'
    when tg_table_name = 'contato_cliente' and tg_op = 'DELETE' then 'contato.excluido'
  end;

  -- evento sem nome na lista congelada (entrada de membro, reenvio de convite): não é auditado
  if acao is null then
    return coalesce(new, old);
  end if;

  if tg_table_name = 'contato_cliente' then
    detalhes := detalhes || jsonb_build_object('cliente_id', linha -> 'cliente_id');
  end if;

  -- apagar o escritório leva a trilha junto (cascata); aí não há mais a quem ligar o evento
  if tg_op = 'DELETE' and not exists (select 1 from public.escritorio e where e.id = escritorio) then
    return old;
  end if;

  insert into public.evento_auditoria (escritorio_id, usuario_id, acao, alvo_tipo, alvo_id, detalhes)
  values (escritorio, (select auth.uid()), acao, tg_table_name, alvo, detalhes);

  return coalesce(new, old);
end;
$$;

revoke all on function privado.auditar() from public, anon, authenticated;

create trigger escritorio_auditoria after insert or update on public.escritorio
  for each row execute function privado.auditar();
create trigger aceite_termos_auditoria after insert on public.aceite_termos
  for each row execute function privado.auditar();
create trigger convite_auditoria after insert or update on public.convite
  for each row execute function privado.auditar();
create trigger membro_auditoria after update or delete on public.membro
  for each row execute function privado.auditar();
create trigger cliente_auditoria after insert or update or delete on public.cliente
  for each row execute function privado.auditar();
create trigger contato_cliente_auditoria after insert or update or delete on public.contato_cliente
  for each row execute function privado.auditar();
