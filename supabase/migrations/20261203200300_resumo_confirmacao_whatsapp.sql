-- Spec 013 · Confirmação do número de WhatsApp do resumo. O número só vale depois que a pessoa digita o
-- código que chegou nele: um número digitado errado nunca recebe a razão social de cliente do escritório.
-- Só o servidor (service_role) chama estas funções; o código nunca vai ao banco, só o hash dele.

/* ---------- Guardar o pedido de código ---------- */

-- Um pedido ativo por pessoa: pedir de novo troca o anterior, zera as tentativas e apaga o texto da
-- mensagem antiga. O número fica aqui, ainda fora de preferencia_resumo, até a confirmação.
create function public.guardar_codigo_do_resumo(
  p_escritorio uuid, p_usuario uuid, p_telefone text, p_codigo_hash text, p_validade_minutos integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.membro m where m.escritorio_id = p_escritorio and m.usuario_id = p_usuario) then
    return false;
  end if;

  update public.mensagem set texto = null, texto_apagado_em = now()
  where id = (select c.mensagem_id from public.resumo_codigo_whatsapp c
              where c.escritorio_id = p_escritorio and c.usuario_id = p_usuario)
    and texto_apagado_em is null;

  -- pedir código para outro número desconfirma o de antes: o resumo volta para o e-mail até a confirmação
  update public.preferencia_resumo set whatsapp_telefone = null, whatsapp_aceite_em = null, atualizada_em = now()
  where escritorio_id = p_escritorio and usuario_id = p_usuario and whatsapp_telefone is distinct from p_telefone;

  insert into public.resumo_codigo_whatsapp as c
    (escritorio_id, usuario_id, whatsapp_telefone, codigo_hash, expira_em)
  values (p_escritorio, p_usuario, p_telefone, p_codigo_hash, now() + make_interval(mins => p_validade_minutos))
  on conflict (escritorio_id, usuario_id) do update set
    whatsapp_telefone = excluded.whatsapp_telefone, codigo_hash = excluded.codigo_hash,
    mensagem_id = null, tentativas = 0, criado_em = now(), expira_em = excluded.expira_em;
  return true;
end;
$$;

create function public.ligar_codigo_do_resumo_a_mensagem(p_escritorio uuid, p_usuario uuid, p_mensagem uuid)
returns boolean
language sql
security definer
set search_path = ''
as $$
  with feito as (
    update public.resumo_codigo_whatsapp set mensagem_id = p_mensagem
    where escritorio_id = p_escritorio and usuario_id = p_usuario
      and exists (select 1 from public.mensagem m where m.id = p_mensagem)
    returning 1)
  select exists (select 1 from feito);
$$;

/* ---------- Confirmar com o código digitado ---------- */

-- Devolve o resultado em vez de lançar erro: a tentativa errada precisa ficar gravada, e um erro
-- desfaria a contagem. 'confirmado' | 'invalido' | 'expirado' | 'esgotado' | 'sem_pedido'.
create function public.confirmar_telefone_do_resumo(p_escritorio uuid, p_usuario uuid, p_codigo_hash text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pedido public.resumo_codigo_whatsapp;
begin
  select * into v_pedido from public.resumo_codigo_whatsapp c
  where c.escritorio_id = p_escritorio and c.usuario_id = p_usuario
  for update;
  if not found then
    return 'sem_pedido';
  end if;
  if v_pedido.expira_em <= now() then
    delete from public.resumo_codigo_whatsapp where escritorio_id = p_escritorio and usuario_id = p_usuario;
    return 'expirado';
  end if;
  if v_pedido.tentativas >= 5 then
    return 'esgotado';
  end if;

  if v_pedido.codigo_hash <> p_codigo_hash then
    update public.resumo_codigo_whatsapp set tentativas = tentativas + 1
    where escritorio_id = p_escritorio and usuario_id = p_usuario;
    return case when v_pedido.tentativas + 1 >= 5 then 'esgotado' else 'invalido' end;
  end if;

  -- Certo: o número e a hora da confirmação entram juntos, e o pedido (e o texto do código) somem.
  insert into public.preferencia_resumo as pr
    (escritorio_id, usuario_id, whatsapp_telefone, whatsapp_aceite_em, atualizada_em)
  values (p_escritorio, p_usuario, v_pedido.whatsapp_telefone, now(), now())
  on conflict (escritorio_id, usuario_id) do update set
    whatsapp_telefone = excluded.whatsapp_telefone, whatsapp_aceite_em = excluded.whatsapp_aceite_em,
    atualizada_em = now();
  update public.mensagem set texto = null, texto_apagado_em = now()
  where id = v_pedido.mensagem_id and texto_apagado_em is null;
  delete from public.resumo_codigo_whatsapp where escritorio_id = p_escritorio and usuario_id = p_usuario;
  return 'confirmado';
end;
$$;

revoke all on function public.guardar_codigo_do_resumo(uuid, uuid, text, text, integer),
  public.ligar_codigo_do_resumo_a_mensagem(uuid, uuid, uuid),
  public.confirmar_telefone_do_resumo(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.guardar_codigo_do_resumo(uuid, uuid, text, text, integer),
  public.ligar_codigo_do_resumo_a_mensagem(uuid, uuid, uuid),
  public.confirmar_telefone_do_resumo(uuid, uuid, text)
  to service_role;
