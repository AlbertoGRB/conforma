-- Spec 020 · Exportação de dados do escritório (só o dono): tabela, funções, bucket privado e rotina.
-- A pessoa só escreve por `pedir_exportacao`; o worker usa as funções de service_role. O pedido entra
-- na fila `rotinas` (nenhuma fila nova). O ZIP fica 7 dias e o arquivo é sempre `<escritorio_id>/<id>.zip`.

create type public.situacao_exportacao as enum ('na_fila', 'gerando', 'pronta', 'falhou', 'expirada');

create table public.exportacao (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null references public.escritorio (id) on delete cascade,
  pedido_por uuid not null,
  situacao public.situacao_exportacao not null default 'na_fila',
  tamanho_bytes bigint check (tamanho_bytes >= 0),
  -- código curto, nunca texto livre nem dado pessoal
  erro text check (erro ~ '^[a-z_]{1,60}$'),
  criado_em timestamptz not null default now(),
  iniciado_em timestamptz,
  pronta_em timestamptz,
  expira_em timestamptz,
  atualizado_em timestamptz not null default now(),
  check (situacao <> 'pronta' or (pronta_em is not null and expira_em is not null))
);

-- Um pedido em andamento por escritório: dois cliques devolvem o mesmo.
create unique index exportacao_em_andamento_unico
  on public.exportacao (escritorio_id) where situacao in ('na_fila', 'gerando');
create index exportacao_lista_idx on public.exportacao (escritorio_id, criado_em desc);

alter table public.exportacao enable row level security;
revoke all on public.exportacao from anon, authenticated;

-- Só o dono lê; nenhuma política de escrita.
create policy exportacao_select on public.exportacao for select to authenticated
  using (privado.tem_papel(escritorio_id, array['dono']::public.papel[]));

grant select (id, escritorio_id, pedido_por, situacao, tamanho_bytes, erro, criado_em, iniciado_em,
  pronta_em, expira_em, atualizado_em)
  on public.exportacao to authenticated;

/* ---------- Quem chama pela sessão (só o dono; não olha a situação da conta) ---------- */

create function public.pedir_exportacao(p_escritorio uuid)
returns table (id uuid, criado boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  existente uuid;
  novo uuid;
begin
  if not privado.tem_papel(p_escritorio, array['dono']::public.papel[]) then
    return;
  end if;

  select e.id into existente from public.exportacao e
  where e.escritorio_id = p_escritorio and e.situacao in ('na_fila', 'gerando');
  if found then
    return query select existente, false;
    return;
  end if;

  insert into public.exportacao (escritorio_id, pedido_por)
  values (p_escritorio, (select auth.uid()))
  returning public.exportacao.id into novo;

  insert into public.evento_auditoria (escritorio_id, usuario_id, acao, alvo_tipo, alvo_id)
  values (p_escritorio, (select auth.uid()), 'exportacao.pedida', 'exportacao', novo);

  perform pgmq.send('rotinas', jsonb_build_object('rotina', 'gerar_exportacoes'));
  return query select novo, true;
end;
$$;

create function public.caminho_da_exportacao(p_exportacao uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  alvo public.exportacao;
begin
  select * into alvo from public.exportacao e where e.id = p_exportacao;
  if not found or not privado.tem_papel(alvo.escritorio_id, array['dono']::public.papel[]) then
    return null;
  end if;
  if alvo.situacao <> 'pronta' or alvo.expira_em <= now() then
    raise exception 'situacao_invalida' using errcode = 'P0001';
  end if;
  -- A trilha vem antes: o servidor só assina a URL depois disto.
  insert into public.evento_auditoria (escritorio_id, usuario_id, acao, alvo_tipo, alvo_id)
  values (alvo.escritorio_id, (select auth.uid()), 'exportacao.baixada', 'exportacao', alvo.id);
  return alvo.escritorio_id::text || '/' || alvo.id::text || '.zip';
end;
$$;

/* ---------- Worker (service_role) ---------- */

-- Pedidos na fila e os que ficaram parados em `gerando` por mais de 10 minutos.
create function public.exportacoes_para_gerar(p_limite integer default 5)
returns table (exportacao_id uuid, escritorio_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.escritorio_id from public.exportacao e
  where e.situacao = 'na_fila'
     or (e.situacao = 'gerando' and e.iniciado_em < now() - interval '10 minutes')
  order by e.criado_em
  limit least(greatest(p_limite, 1), 50);
$$;

create function public.iniciar_exportacao(p_exportacao uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  update public.exportacao e set situacao = 'gerando', iniciado_em = now(), atualizado_em = now()
  where e.id = p_exportacao
    and (e.situacao = 'na_fila' or (e.situacao = 'gerando' and e.iniciado_em < now() - interval '10 minutes'));
  get diagnostics n = row_count;
  return n > 0;
end;
$$;

-- Falha passageira: o pedido volta para a fila e a rotina tenta de novo.
create function public.devolver_exportacao(p_exportacao uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  update public.exportacao e set situacao = 'na_fila', atualizado_em = now()
  where e.id = p_exportacao and e.situacao = 'gerando';
  get diagnostics n = row_count;
  return n > 0;
end;
$$;

create function public.concluir_exportacao(p_exportacao uuid, p_tamanho bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  alvo public.exportacao;
begin
  update public.exportacao e set situacao = 'pronta', tamanho_bytes = p_tamanho, erro = null,
    pronta_em = now(), expira_em = now() + interval '7 days', atualizado_em = now()
  where e.id = p_exportacao and e.situacao = 'gerando'
  returning * into alvo;
  if not found then
    return false;
  end if;
  insert into public.evento_auditoria (escritorio_id, usuario_id, acao, alvo_tipo, alvo_id)
  values (alvo.escritorio_id, alvo.pedido_por, 'exportacao.gerada', 'exportacao', alvo.id);
  return true;
end;
$$;

create function public.falhar_exportacao(p_exportacao uuid, p_erro text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  alvo public.exportacao;
begin
  update public.exportacao e set situacao = 'falhou', erro = p_erro, atualizado_em = now()
  where e.id = p_exportacao and e.situacao in ('na_fila', 'gerando')
  returning * into alvo;
  if not found then
    return false;
  end if;
  insert into public.evento_auditoria (escritorio_id, usuario_id, acao, alvo_tipo, alvo_id)
  values (alvo.escritorio_id, alvo.pedido_por, 'exportacao.falhou', 'exportacao', alvo.id);
  return true;
end;
$$;

-- O ZIP vencido sai do Storage primeiro; só depois a linha vira `expirada`.
create function public.limpar_exportacoes(p_limite integer default 500)
returns table (exportacao_id uuid, caminho text)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.escritorio_id::text || '/' || e.id::text || '.zip'
  from public.exportacao e
  where e.situacao = 'pronta' and e.expira_em <= now()
  order by e.expira_em
  limit least(greatest(p_limite, 1), 5000);
$$;

create function public.marcar_exportacoes_expiradas(p_exportacoes uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  update public.exportacao e set situacao = 'expirada', atualizado_em = now()
  where e.id = any (p_exportacoes) and e.situacao = 'pronta' and e.expira_em <= now();
  get diagnostics n = row_count;
  return n;
end;
$$;

-- ZIP no bucket que nenhuma exportação pronta aponta (escritório apagado, remoção que falhou).
create function public.exportacoes_orfas(p_limite integer default 500)
returns table (caminho text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.name
  from storage.objects o
  where o.bucket_id = 'exportacoes'
    and o.created_at < now() - interval '1 day'
    and not exists (
      select 1 from public.exportacao e
      where e.situacao = 'pronta'
        and e.escritorio_id::text || '/' || e.id::text || '.zip' = o.name
    )
  order by o.created_at
  limit least(greatest(p_limite, 1), 5000);
$$;

/* ---------- Quem executa o quê ---------- */

comment on function public.pedir_exportacao(uuid) is 'rpc: o dono pede a exportação dos dados (cria, enfileira e deixa trilha)';
comment on function public.caminho_da_exportacao(uuid) is 'rpc: o dono baixa a exportação pronta (grava a trilha e devolve o caminho)';

revoke all on function public.pedir_exportacao(uuid) from public, anon;
revoke all on function public.caminho_da_exportacao(uuid) from public, anon;
grant execute on function public.pedir_exportacao(uuid) to authenticated;
grant execute on function public.caminho_da_exportacao(uuid) to authenticated;

revoke all on function public.exportacoes_para_gerar(integer) from public, anon, authenticated;
revoke all on function public.iniciar_exportacao(uuid) from public, anon, authenticated;
revoke all on function public.devolver_exportacao(uuid) from public, anon, authenticated;
revoke all on function public.concluir_exportacao(uuid, bigint) from public, anon, authenticated;
revoke all on function public.falhar_exportacao(uuid, text) from public, anon, authenticated;
revoke all on function public.limpar_exportacoes(integer) from public, anon, authenticated;
revoke all on function public.marcar_exportacoes_expiradas(uuid[]) from public, anon, authenticated;
revoke all on function public.exportacoes_orfas(integer) from public, anon, authenticated;
grant execute on function public.exportacoes_para_gerar(integer) to service_role;
grant execute on function public.iniciar_exportacao(uuid) to service_role;
grant execute on function public.devolver_exportacao(uuid) to service_role;
grant execute on function public.concluir_exportacao(uuid, bigint) to service_role;
grant execute on function public.falhar_exportacao(uuid, text) to service_role;
grant execute on function public.limpar_exportacoes(integer) to service_role;
grant execute on function public.marcar_exportacoes_expiradas(uuid[]) to service_role;
grant execute on function public.exportacoes_orfas(integer) to service_role;

/* ---------- Bucket privado e rotina ---------- */

-- Nenhuma política de propósito: só o service_role lê e grava; o dono baixa por URL assinada de 5 minutos.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('exportacoes', 'exportacoes', false, 104857600, array['application/zip'])
on conflict (id) do nothing;

select cron.schedule(
  'expirar-exportacoes', '40 5 * * *',
  $$select pgmq.send('rotinas', '{"rotina": "expirar_exportacoes"}'::jsonb)$$
);
-- Nasce desligada, como as outras; o deploy validado liga.
select cron.alter_job(jobid, active := false) from cron.job where jobname = 'expirar-exportacoes';
