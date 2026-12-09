-- Onda 2: filas pgmq entre o web e o worker (specs 003, 008 e 016).
-- Só o service_role (worker e adapters/supabase/admin.ts) mexe nas filas, e só pelas funções abaixo.

create extension if not exists pgmq;

select pgmq.create('lotes');            -- 003: { loteId, idRequisicao }
select pgmq.create('analises');         -- 003 → 004: { notaId, escritorioId, idRequisicao }
select pgmq.create('cobranca');         -- 008: { eventoId }
select pgmq.create('mensagens');        -- 016: { mensagemId }
select pgmq.create('whatsapp_eventos'); -- 016: eventos do webhook da Evolution
select pgmq.create('rotinas');          -- pg_cron → worker: { rotina, idRequisicao }

-- Lista fechada: a função não abre fila que não existe na spec.
create function privado.fila_conhecida(fila text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select fila in ('lotes', 'analises', 'cobranca', 'mensagens', 'whatsapp_eventos', 'rotinas');
$$;

create function public.fila_enviar(fila text, mensagem jsonb, atraso_segundos integer default 0)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  id bigint;
begin
  if not privado.fila_conhecida(fila) then
    raise exception 'fila desconhecida' using errcode = '22023';
  end if;
  select s into id from pgmq.send(fila, mensagem, atraso_segundos) as s;
  return id;
end;
$$;

-- Lê e esconde a mensagem por `visibilidade_segundos`; se o worker cair, ela volta para a fila.
create function public.fila_ler(fila text, visibilidade_segundos integer, quantidade integer)
returns table (id bigint, tentativas integer, enfileirada_em timestamptz, mensagem jsonb)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not privado.fila_conhecida(fila) then
    raise exception 'fila desconhecida' using errcode = '22023';
  end if;
  return query
    select r.msg_id, r.read_ct, r.enqueued_at, r.message
    from pgmq.read(fila, visibilidade_segundos, quantidade) as r;
end;
$$;

create function public.fila_apagar(fila text, id bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not privado.fila_conhecida(fila) then
    raise exception 'fila desconhecida' using errcode = '22023';
  end if;
  return pgmq.delete(fila, id);
end;
$$;

-- Mensagem que falhou de vez vai para o arquivo da fila, que serve de trilha.
create function public.fila_arquivar(fila text, id bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not privado.fila_conhecida(fila) then
    raise exception 'fila desconhecida' using errcode = '22023';
  end if;
  return pgmq.archive(fila, id);
end;
$$;

-- Devolve a mensagem para a fila depois de `atraso_segundos` (erro temporário com espera).
create function public.fila_adiar(fila text, id bigint, atraso_segundos integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not privado.fila_conhecida(fila) then
    raise exception 'fila desconhecida' using errcode = '22023';
  end if;
  perform pgmq.set_vt(fila, id, atraso_segundos);
  return true;
end;
$$;

revoke all on function privado.fila_conhecida(text) from public, anon, authenticated;
revoke all on function public.fila_enviar(text, jsonb, integer) from public, anon, authenticated;
revoke all on function public.fila_ler(text, integer, integer) from public, anon, authenticated;
revoke all on function public.fila_apagar(text, bigint) from public, anon, authenticated;
revoke all on function public.fila_arquivar(text, bigint) from public, anon, authenticated;
revoke all on function public.fila_adiar(text, bigint, integer) from public, anon, authenticated;
grant execute on function privado.fila_conhecida(text) to service_role;
grant execute on function public.fila_enviar(text, jsonb, integer) to service_role;
grant execute on function public.fila_ler(text, integer, integer) to service_role;
grant execute on function public.fila_apagar(text, bigint) to service_role;
grant execute on function public.fila_arquivar(text, bigint) to service_role;
grant execute on function public.fila_adiar(text, bigint, integer) to service_role;

-- Convenção da onda 2: função de public que authenticated executa leva um comentário "rpc: ...".
-- O pgTAP 01 confere a marca; o teste de cada spec confere as próprias funções.
comment on function public.criar_escritorio(text, text, text) is 'rpc: cria o escritório e a pessoa dona (001)';
comment on function public.aceitar_convite(text) is 'rpc: aceita o convite pelo token (001)';
comment on function public.equipe_do_escritorio() is 'rpc: membros com e-mail (001)';
