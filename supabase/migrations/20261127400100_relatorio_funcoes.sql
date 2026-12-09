-- Spec 007 · Relatório do cliente: funções, bucket privado, retenção e rotina (passo 3).
-- A pessoa só escreve por estas funções (security definer, search_path fixo, comentário `rpc:`).
-- O worker usa as de service_role. A fila `relatorios` já vem na base do piloto.

create function privado.conta_escreve(escritorio uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(privado.situacao_da_conta(escritorio) not in ('suspensa', 'cancelada'), false);
$$;
revoke all on function privado.conta_escreve(uuid) from public, anon, authenticated;

/* ---------- Quem chama pela sessão ---------- */

create function public.criar_rascunho_do_relatorio(
  p_cliente uuid, p_competencia date, p_linguagem text, p_secoes text[], p_dados jsonb,
  p_recado text, p_recado_origem text, p_versao_regras text
)
returns table (id uuid, criado boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  cli public.cliente;
  existente uuid;
  novo uuid;
begin
  select * into cli from public.cliente c where c.id = p_cliente;
  if not found or not privado.tem_papel(cli.escritorio_id, array['dono', 'analista']::public.papel[]) then
    return;
  end if;
  if not privado.conta_escreve(cli.escritorio_id) then
    raise exception 'conta_suspensa' using errcode = 'P0001';
  end if;
  if cli.situacao <> 'ativo' then
    raise exception 'cliente_inativo' using errcode = 'P0001';
  end if;

  select r.id into existente from public.relatorio r
  where r.escritorio_id = cli.escritorio_id and r.cliente_id = p_cliente
    and r.competencia = p_competencia and r.linguagem = p_linguagem
    and r.situacao in ('rascunho', 'na_fila', 'gerando');
  if found then
    return query select existente, false;
    return;
  end if;

  insert into public.relatorio (escritorio_id, cliente_id, competencia, linguagem, secoes, dados, recado,
    recado_origem, versao_regras, versao_modelo, criado_por)
  values (cli.escritorio_id, p_cliente, p_competencia, p_linguagem, p_secoes, p_dados, nullif(p_recado, ''),
    p_recado_origem, p_versao_regras, coalesce((p_dados ->> 'versaoDoModelo')::int, 1), (select auth.uid()))
  returning public.relatorio.id into novo;

  insert into public.evento_auditoria (escritorio_id, usuario_id, acao, alvo_tipo, alvo_id, detalhes)
  values (cli.escritorio_id, (select auth.uid()), 'relatorio.criado', 'relatorio', novo,
    jsonb_build_object('competencia', p_competencia, 'linguagem', p_linguagem));
  return query select novo, true;
end;
$$;

create function public.editar_recado_do_relatorio(p_relatorio uuid, p_recado text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  alvo public.relatorio;
begin
  select * into alvo from public.relatorio r where r.id = p_relatorio;
  if not found or not privado.tem_papel(alvo.escritorio_id, array['dono', 'analista']::public.papel[]) then
    return false;
  end if;
  if not privado.conta_escreve(alvo.escritorio_id) then
    raise exception 'conta_suspensa' using errcode = 'P0001';
  end if;
  if alvo.situacao <> 'rascunho' then
    raise exception 'situacao_invalida' using errcode = 'P0001';
  end if;

  update public.relatorio r set
    recado = nullif(p_recado, ''),
    recado_origem = 'editado',
    dados = jsonb_set(r.dados, '{recado}',
      case when nullif(p_recado, '') is null then 'null'::jsonb
           else jsonb_build_object('texto', p_recado, 'origem', 'editado') end),
    atualizado_em = now()
  where r.id = p_relatorio;

  insert into public.evento_auditoria (escritorio_id, usuario_id, acao, alvo_tipo, alvo_id)
  values (alvo.escritorio_id, (select auth.uid()), 'relatorio.recado_editado', 'relatorio', alvo.id);
  return true;
end;
$$;

create function public.pedir_geracao_do_relatorio(p_relatorio uuid, p_id_requisicao text)
returns public.situacao_relatorio
language plpgsql
security definer
set search_path = ''
as $$
declare
  alvo public.relatorio;
begin
  select * into alvo from public.relatorio r where r.id = p_relatorio for update;
  if not found or not privado.tem_papel(alvo.escritorio_id, array['dono', 'analista']::public.papel[]) then
    return null;
  end if;
  if not privado.conta_escreve(alvo.escritorio_id) then
    raise exception 'conta_suspensa' using errcode = 'P0001';
  end if;
  -- Dois cliques ou repetição: devolve o estado atual sem enfileirar de novo.
  if alvo.situacao in ('na_fila', 'gerando', 'pronto') then
    return alvo.situacao;
  end if;
  if alvo.situacao <> 'rascunho' then
    raise exception 'situacao_invalida' using errcode = 'P0001';
  end if;
  if alvo.criado_em < now() - interval '24 hours' then
    raise exception 'rascunho_vencido' using errcode = 'P0001';
  end if;

  update public.relatorio r set situacao = 'na_fila', atualizado_em = now() where r.id = p_relatorio;
  perform pgmq.send('relatorios', jsonb_build_object(
    'relatorioId', alvo.id, 'escritorioId', alvo.escritorio_id, 'idRequisicao', left(p_id_requisicao, 100)));
  return 'na_fila';
end;
$$;

create function public.detalhe_do_relatorio(p_relatorio uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  alvo public.relatorio;
begin
  select * into alvo from public.relatorio r where r.id = p_relatorio and r.apagado_em is null;
  if not found or not privado.tem_papel(alvo.escritorio_id, array['dono', 'analista']::public.papel[]) then
    return null;
  end if;
  return to_jsonb(alvo);
end;
$$;

create function public.caminho_do_relatorio(p_relatorio uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  alvo public.relatorio;
begin
  select * into alvo from public.relatorio r where r.id = p_relatorio;
  if not found or not privado.tem_papel(alvo.escritorio_id, array['dono', 'analista']::public.papel[]) then
    return null;
  end if;
  if alvo.situacao <> 'pronto' or alvo.apagado_em is not null or alvo.arquivo_caminho is null
     or alvo.gerado_em < now() - interval '12 months' then
    raise exception 'situacao_invalida' using errcode = 'P0001';
  end if;
  -- A trilha vem antes: o servidor só assina a URL depois disto.
  insert into public.evento_auditoria (escritorio_id, usuario_id, acao, alvo_tipo, alvo_id)
  values (alvo.escritorio_id, (select auth.uid()), 'relatorio.baixado', 'relatorio', alvo.id);
  return alvo.arquivo_caminho;
end;
$$;

-- Rascunho: dono e analista. Gerado: só o dono. Devolve o caminho a apagar no Storage ('' se não há).
create function public.apagar_relatorio(p_relatorio uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  alvo public.relatorio;
  caminho text;
begin
  select * into alvo from public.relatorio r where r.id = p_relatorio and r.apagado_em is null;
  if not found or not privado.tem_papel(alvo.escritorio_id, array['dono', 'analista']::public.papel[]) then
    return null;
  end if;
  if not privado.conta_escreve(alvo.escritorio_id) then
    raise exception 'conta_suspensa' using errcode = 'P0001';
  end if;
  if alvo.situacao in ('na_fila', 'gerando') then
    raise exception 'situacao_invalida' using errcode = 'P0001';
  end if;
  if alvo.situacao <> 'rascunho' and not privado.tem_papel(alvo.escritorio_id, array['dono']::public.papel[]) then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;

  caminho := coalesce(alvo.arquivo_caminho, '');
  if alvo.situacao = 'rascunho' then
    delete from public.relatorio r where r.id = p_relatorio;
  else
    update public.relatorio r set apagado_em = now(), dados = '{}', recado = null, arquivo_caminho = null,
      atualizado_em = now() where r.id = p_relatorio;
  end if;
  insert into public.evento_auditoria (escritorio_id, usuario_id, acao, alvo_tipo, alvo_id)
  values (alvo.escritorio_id, (select auth.uid()), 'relatorio.apagado', 'relatorio', alvo.id);
  return caminho;
end;
$$;

/* ---------- Worker (service_role) ---------- */

create function public.contexto_do_relatorio(p_relatorio uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'situacao', r.situacao, 'escritorioId', r.escritorio_id, 'clienteId', r.cliente_id,
    'dados', r.dados, 'podeEscrever', privado.conta_escreve(r.escritorio_id))
  from public.relatorio r where r.id = p_relatorio and r.apagado_em is null;
$$;

-- na_fila vira gerando; um gerando parado há mais de 10 minutos pode ser retomado.
create function public.iniciar_relatorio(p_relatorio uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  update public.relatorio r set situacao = 'gerando', iniciado_em = now(), atualizado_em = now()
  where r.id = p_relatorio and r.apagado_em is null
    and (r.situacao = 'na_fila' or (r.situacao = 'gerando' and r.iniciado_em < now() - interval '10 minutes'));
  get diagnostics n = row_count;
  return n > 0;
end;
$$;

create function public.concluir_relatorio(
  p_relatorio uuid, p_caminho text, p_tamanho integer, p_paginas integer, p_duracao_ms integer,
  p_dados jsonb default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  alvo public.relatorio;
begin
  update public.relatorio r set situacao = 'pronto', arquivo_caminho = p_caminho, tamanho_bytes = p_tamanho,
    paginas = p_paginas, duracao_ms = p_duracao_ms, gerado_em = now(), motivo_falha = null,
    dados = coalesce(p_dados, r.dados), atualizado_em = now()
  where r.id = p_relatorio and r.situacao = 'gerando'
  returning * into alvo;
  if not found then
    return false;
  end if;
  insert into public.evento_auditoria (escritorio_id, usuario_id, acao, alvo_tipo, alvo_id, detalhes)
  values (alvo.escritorio_id, alvo.criado_por, 'relatorio.gerado', 'relatorio', alvo.id,
    jsonb_build_object('competencia', alvo.competencia, 'linguagem', alvo.linguagem));
  return true;
end;
$$;

create function public.falhar_relatorio(p_relatorio uuid, p_motivo text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  update public.relatorio r set situacao = 'falhou', motivo_falha = p_motivo, atualizado_em = now()
  where r.id = p_relatorio and r.situacao in ('na_fila', 'gerando');
  get diagnostics n = row_count;
  return n > 0;
end;
$$;

-- Retenção. Rascunho de mais de 7 dias some; gerando parado há mais de 10 minutos volta para a fila;
-- o PDF de mais de 12 meses é devolvido para o worker apagar do Storage e marcar depois.
create function public.limpar_relatorios(p_limite integer default 500)
returns table (relatorio_id uuid, caminho text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  parada record;
begin
  delete from public.relatorio r where r.situacao = 'rascunho' and r.criado_em < now() - interval '7 days';

  for parada in
    select r.id, r.escritorio_id from public.relatorio r
    where r.situacao = 'gerando' and r.iniciado_em < now() - interval '10 minutes' and r.apagado_em is null
    limit least(greatest(p_limite, 1), 5000)
  loop
    update public.relatorio r set situacao = 'na_fila', atualizado_em = now() where r.id = parada.id;
    perform pgmq.send('relatorios', jsonb_build_object(
      'relatorioId', parada.id, 'escritorioId', parada.escritorio_id, 'idRequisicao', 'desencalhe'));
  end loop;

  return query
    select r.id, r.arquivo_caminho from public.relatorio r
    where r.situacao = 'pronto' and r.apagado_em is null and r.arquivo_caminho is not null
      and r.gerado_em < now() - interval '12 months'
    order by r.gerado_em
    limit least(greatest(p_limite, 1), 5000);
end;
$$;

create function public.marcar_relatorios_apagados(p_relatorios uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  update public.relatorio r set apagado_em = now(), dados = '{}', recado = null, arquivo_caminho = null,
    atualizado_em = now()
  where r.id = any (p_relatorios) and r.apagado_em is null and r.situacao = 'pronto';
  get diagnostics n = row_count;
  return n;
end;
$$;

/* ---------- Quem executa o quê ---------- */

comment on function public.criar_rascunho_do_relatorio(uuid, date, text, text[], jsonb, text, text, text) is 'rpc: cria o rascunho (ou devolve o existente) com trilha';
comment on function public.editar_recado_do_relatorio(uuid, text) is 'rpc: edita o recado do rascunho com trilha';
comment on function public.pedir_geracao_do_relatorio(uuid, text) is 'rpc: muda o rascunho para na_fila e enfileira na mesma transação';
comment on function public.detalhe_do_relatorio(uuid) is 'rpc: linha e retrato do relatório visível';
comment on function public.caminho_do_relatorio(uuid) is 'rpc: grava a trilha e devolve o caminho do PDF pronto';
comment on function public.apagar_relatorio(uuid) is 'rpc: apaga o rascunho (dono e analista) ou o gerado (só dono)';

revoke all on function public.criar_rascunho_do_relatorio(uuid, date, text, text[], jsonb, text, text, text) from public, anon;
revoke all on function public.editar_recado_do_relatorio(uuid, text) from public, anon;
revoke all on function public.pedir_geracao_do_relatorio(uuid, text) from public, anon;
revoke all on function public.detalhe_do_relatorio(uuid) from public, anon;
revoke all on function public.caminho_do_relatorio(uuid) from public, anon;
revoke all on function public.apagar_relatorio(uuid) from public, anon;
grant execute on function public.criar_rascunho_do_relatorio(uuid, date, text, text[], jsonb, text, text, text) to authenticated;
grant execute on function public.editar_recado_do_relatorio(uuid, text) to authenticated;
grant execute on function public.pedir_geracao_do_relatorio(uuid, text) to authenticated;
grant execute on function public.detalhe_do_relatorio(uuid) to authenticated;
grant execute on function public.caminho_do_relatorio(uuid) to authenticated;
grant execute on function public.apagar_relatorio(uuid) to authenticated;

revoke all on function public.contexto_do_relatorio(uuid) from public, anon, authenticated;
revoke all on function public.iniciar_relatorio(uuid) from public, anon, authenticated;
revoke all on function public.concluir_relatorio(uuid, text, integer, integer, integer, jsonb) from public, anon, authenticated;
revoke all on function public.falhar_relatorio(uuid, text) from public, anon, authenticated;
revoke all on function public.limpar_relatorios(integer) from public, anon, authenticated;
revoke all on function public.marcar_relatorios_apagados(uuid[]) from public, anon, authenticated;
grant execute on function public.contexto_do_relatorio(uuid) to service_role;
grant execute on function public.iniciar_relatorio(uuid) to service_role;
grant execute on function public.concluir_relatorio(uuid, text, integer, integer, integer, jsonb) to service_role;
grant execute on function public.falhar_relatorio(uuid, text) to service_role;
grant execute on function public.limpar_relatorios(integer) to service_role;
grant execute on function public.marcar_relatorios_apagados(uuid[]) to service_role;

/* ---------- Bucket privado e rotina ---------- */

-- Nenhuma política de propósito: só o service_role lê e grava; a pessoa baixa por URL assinada de 60 s.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('relatorios', 'relatorios', false, 5242880, array['application/pdf'])
on conflict (id) do nothing;

select cron.schedule(
  'limpar-relatorios', '50 5 * * *',
  $$select public.fila_enviar('rotinas', '{"rotina": "limpar_relatorios"}'::jsonb)$$
);
-- Nasce desligada, como as outras; o deploy validado liga.
select cron.alter_job(jobid, active := false) from cron.job where jobname = 'limpar-relatorios';
