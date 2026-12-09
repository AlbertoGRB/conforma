-- Spec 004 · Estados da pendência e da causa, nota faltando ignorada, Simples do cliente e reanálise.
-- Dono e analista alteram; leitura só vê. Toda função confere o papel e a situação da conta, devolve
-- nulo quando a linha não é visível para quem chama (a API responde 404) e deixa trilha em
-- `evento_auditoria`, sem nome nem valor.

create function privado.exigir_escrita(p_escritorio uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not privado.tem_papel(p_escritorio, array['dono', 'analista']::public.papel[]) then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if privado.situacao_da_conta(p_escritorio) not in ('teste', 'ativa', 'atrasada') then
    raise exception 'conta_suspensa' using errcode = 'P0001';
  end if;
end;
$$;

-- Muda o estado das pendências de uma causa (corrigir, ignorar ou reabrir). Devolve quantas mudaram.
create function privado.baixar_causa(p_causa uuid, p_para public.situacao_pendencia, p_motivo public.motivo_ignorar)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.causa%rowtype;
  alteradas integer;
  notas uuid[];
begin
  select * into c from public.causa
  where id = p_causa and escritorio_id in (select privado.escritorios_do_usuario());
  if not found then
    return null;
  end if;
  perform privado.exigir_escrita(c.escritorio_id);
  if p_para = 'ignorada' and p_motivo is null then
    raise exception 'motivo_obrigatorio' using errcode = '22023';
  end if;

  with mudou as (
    update public.pendencia p set
      situacao = p_para,
      motivo_ignorar = case when p_para = 'ignorada' then p_motivo end,
      baixada_em = case when p_para = 'aberta' then null else now() end,
      baixada_por = case when p_para = 'aberta' then null else (select auth.uid()) end,
      atualizada_em = now()
    where p.causa_id = c.id
      and p.situacao = any (case when p_para = 'aberta'
        then array['corrigida', 'ignorada']::public.situacao_pendencia[]
        else array['aberta']::public.situacao_pendencia[] end)
    returning p.nota_id
  )
  select count(*)::int, coalesce(array_agg(distinct nota_id), '{}') into alteradas, notas from mudou;

  if alteradas > 0 then
    update public.causa set
      situacao = p_para,
      motivo_ignorar = case when p_para = 'ignorada' then p_motivo end,
      baixada_em = case when p_para = 'aberta' then null else now() end,
      baixada_por = case when p_para = 'aberta' then null else (select auth.uid()) end
    where id = c.id;
    perform privado.recalcular_causa(c.id);
    perform privado.recalcular_nota(x) from unnest(notas) as x;
    insert into public.evento_auditoria (escritorio_id, usuario_id, acao, alvo_tipo, alvo_id, detalhes)
    values (c.escritorio_id, (select auth.uid()),
      case p_para when 'corrigida' then 'causa.corrigida' when 'ignorada' then 'causa.ignorada' else 'causa.reaberta' end,
      'causa', c.id, jsonb_build_object('codigo', c.codigo, 'motivo', p_motivo, 'quantidade', alteradas));
  end if;
  return alteradas;
end;
$$;

create function privado.baixar_pendencia(p_pendencia uuid, p_para public.situacao_pendencia, p_motivo public.motivo_ignorar)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.pendencia%rowtype;
  alteradas integer;
begin
  select * into p from public.pendencia
  where id = p_pendencia and escritorio_id in (select privado.escritorios_do_usuario());
  if not found then
    return null;
  end if;
  perform privado.exigir_escrita(p.escritorio_id);
  if p_para = 'ignorada' and p_motivo is null then
    raise exception 'motivo_obrigatorio' using errcode = '22023';
  end if;

  update public.pendencia set
    situacao = p_para,
    motivo_ignorar = case when p_para = 'ignorada' then p_motivo end,
    baixada_em = case when p_para = 'aberta' then null else now() end,
    baixada_por = case when p_para = 'aberta' then null else (select auth.uid()) end,
    atualizada_em = now()
  where id = p.id
    and situacao = any (case when p_para = 'aberta'
      then array['corrigida', 'ignorada']::public.situacao_pendencia[]
      else array['aberta']::public.situacao_pendencia[] end);
  get diagnostics alteradas = row_count;

  if alteradas > 0 then
    perform privado.recalcular_causa(p.causa_id);
    perform privado.recalcular_nota(p.nota_id);
    insert into public.evento_auditoria (escritorio_id, usuario_id, acao, alvo_tipo, alvo_id, detalhes)
    values (p.escritorio_id, (select auth.uid()),
      case p_para when 'corrigida' then 'pendencia.corrigida' when 'ignorada' then 'pendencia.ignorada' else 'pendencia.reaberta' end,
      'pendencia', p.id, jsonb_build_object('codigo', p.codigo, 'motivo', p_motivo, 'quantidade', 1));
  end if;
  return alteradas;
end;
$$;

create function privado.ignorar_nota_faltando(p_aviso uuid, p_motivo public.motivo_nota_faltando)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.nota_faltando%rowtype;
begin
  select * into a from public.nota_faltando
  where id = p_aviso and escritorio_id in (select privado.escritorios_do_usuario());
  if not found then
    return null;
  end if;
  perform privado.exigir_escrita(a.escritorio_id);
  if p_motivo is null then
    raise exception 'motivo_obrigatorio' using errcode = '22023';
  end if;
  if a.situacao <> 'aberta' then
    return 0;
  end if;
  update public.nota_faltando set situacao = 'ignorada', motivo = p_motivo,
    baixada_por = (select auth.uid()), atualizada_em = now()
  where id = a.id;
  insert into public.evento_auditoria (escritorio_id, usuario_id, acao, alvo_tipo, alvo_id, detalhes)
  values (a.escritorio_id, (select auth.uid()), 'nota_faltando.ignorada', 'nota_faltando', a.id,
    jsonb_build_object('tipo', a.tipo, 'motivo', p_motivo, 'quantidade', 1));
  return 1;
end;
$$;

-- Atividade e alíquotas do Simples: a lista de alíquotas é substituída inteira.
create function privado.salvar_simples_do_cliente(p_cliente uuid, p_c_ativ_sn text, p_aliquotas jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.cliente%rowtype;
begin
  select * into c from public.cliente
  where id = p_cliente and escritorio_id in (select privado.escritorios_do_usuario());
  if not found then
    return false;
  end if;
  perform privado.exigir_escrita(c.escritorio_id);
  if jsonb_typeof(coalesce(p_aliquotas, '[]')) <> 'array' or jsonb_array_length(coalesce(p_aliquotas, '[]')) > 36 then
    raise exception 'aliquotas_invalidas' using errcode = '22023';
  end if;

  insert into public.config_simples_cliente (cliente_id, escritorio_id, c_ativ_sn, atualizada_por)
  values (c.id, c.escritorio_id, p_c_ativ_sn, (select auth.uid()))
  on conflict (cliente_id) do update set c_ativ_sn = excluded.c_ativ_sn,
    atualizada_por = excluded.atualizada_por, atualizada_em = now();

  delete from public.aliquota_simples_cliente where cliente_id = c.id;
  insert into public.aliquota_simples_cliente (cliente_id, competencia, escritorio_id, p_ibs, p_cbs, atualizada_por)
  select c.id, (x.competencia || '-01')::date, c.escritorio_id, x."pIBS", x."pCBS", (select auth.uid())
  from jsonb_to_recordset(coalesce(p_aliquotas, '[]')) as x (competencia text, "pIBS" numeric, "pCBS" numeric)
  on conflict (cliente_id, competencia) do update set p_ibs = excluded.p_ibs, p_cbs = excluded.p_cbs;

  insert into public.evento_auditoria (escritorio_id, usuario_id, acao, alvo_tipo, alvo_id, detalhes)
  values (c.escritorio_id, (select auth.uid()), 'cliente.simples_salvo', 'cliente', c.id,
    jsonb_build_object('atividade', p_c_ativ_sn is not null, 'quantidade', jsonb_array_length(coalesce(p_aliquotas, '[]'))));
  return true;
end;
$$;

-- Reanálise de uma nota, ou das notas lidas de um cliente (competência opcional), até 5.000.
create function privado.pedir_reanalise(p_nota uuid, p_cliente uuid, p_competencia date, p_id_requisicao text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  escritorio uuid;
  ids uuid[];
  id uuid;
begin
  if p_nota is not null then
    select n.escritorio_id, array[n.id] into escritorio, ids
    from public.nota n join public.cliente c on c.id = n.cliente_id
    where n.id = p_nota and n.situacao = 'lida' and n.escritorio_id in (select privado.escritorios_do_usuario());
    if escritorio is null then
      return null;
    end if;
    perform privado.exigir_escrita(escritorio);
    if exists (select 1 from public.nota n join public.cliente c on c.id = n.cliente_id
               where n.id = p_nota and c.situacao <> 'ativo') then
      raise exception 'cliente_inativo' using errcode = 'P0001';
    end if;
  else
    select c.escritorio_id into escritorio from public.cliente c
    where c.id = p_cliente and c.escritorio_id in (select privado.escritorios_do_usuario());
    if escritorio is null then
      return null;
    end if;
    perform privado.exigir_escrita(escritorio);
    if exists (select 1 from public.cliente c where c.id = p_cliente and c.situacao <> 'ativo') then
      raise exception 'cliente_inativo' using errcode = 'P0001';
    end if;
    if p_competencia is not null and p_competencia > (now() at time zone 'America/Sao_Paulo')::date then
      raise exception 'competencia_futura' using errcode = 'P0001';
    end if;
    select coalesce(array_agg(n.id), '{}') into ids from (
      select n.id from public.nota n
      where n.cliente_id = p_cliente and n.situacao = 'lida'
        and (p_competencia is null or n.competencia = date_trunc('month', p_competencia)::date)
      limit 5001) n;
    if cardinality(ids) > 5000 then
      raise exception 'escopo_grande' using errcode = 'P0001';
    end if;
  end if;

  foreach id in array ids loop
    perform pgmq.send('analises', jsonb_build_object('notaId', id, 'escritorioId', escritorio,
      'idRequisicao', left(p_id_requisicao, 100), 'motivo', 'reanalise'));
  end loop;
  insert into public.evento_auditoria (escritorio_id, usuario_id, acao, alvo_tipo, alvo_id, detalhes)
  values (escritorio, (select auth.uid()), 'analise.reanalise_pedida', case when p_nota is not null then 'nota' else 'cliente' end,
    coalesce(p_cliente, p_nota), jsonb_build_object('quantidade', cardinality(ids)));
  return cardinality(ids);
end;
$$;

revoke all on function privado.exigir_escrita(uuid) from public, anon, authenticated;
revoke all on function privado.baixar_causa(uuid, public.situacao_pendencia, public.motivo_ignorar) from public, anon, authenticated;
revoke all on function privado.baixar_pendencia(uuid, public.situacao_pendencia, public.motivo_ignorar) from public, anon, authenticated;
revoke all on function privado.ignorar_nota_faltando(uuid, public.motivo_nota_faltando) from public, anon, authenticated;
revoke all on function privado.salvar_simples_do_cliente(uuid, text, jsonb) from public, anon, authenticated;
revoke all on function privado.pedir_reanalise(uuid, uuid, date, text) from public, anon, authenticated;

/* ---------- Wrappers públicos (o que a API chama) ---------- */

create function public.corrigir_causa(p_causa uuid) returns integer
language sql security definer set search_path = ''
as $$ select privado.baixar_causa(p_causa, 'corrigida', null); $$;
create function public.ignorar_causa(p_causa uuid, p_motivo public.motivo_ignorar) returns integer
language sql security definer set search_path = ''
as $$ select privado.baixar_causa(p_causa, 'ignorada', p_motivo); $$;
create function public.reabrir_causa(p_causa uuid) returns integer
language sql security definer set search_path = ''
as $$ select privado.baixar_causa(p_causa, 'aberta', null); $$;
create function public.corrigir_pendencia(p_pendencia uuid) returns integer
language sql security definer set search_path = ''
as $$ select privado.baixar_pendencia(p_pendencia, 'corrigida', null); $$;
create function public.ignorar_pendencia(p_pendencia uuid, p_motivo public.motivo_ignorar) returns integer
language sql security definer set search_path = ''
as $$ select privado.baixar_pendencia(p_pendencia, 'ignorada', p_motivo); $$;
create function public.reabrir_pendencia(p_pendencia uuid) returns integer
language sql security definer set search_path = ''
as $$ select privado.baixar_pendencia(p_pendencia, 'aberta', null); $$;
create function public.ignorar_nota_faltando(p_aviso uuid, p_motivo public.motivo_nota_faltando) returns integer
language sql security definer set search_path = ''
as $$ select privado.ignorar_nota_faltando(p_aviso, p_motivo); $$;
create function public.salvar_simples_do_cliente(p_cliente uuid, p_c_ativ_sn text, p_aliquotas jsonb) returns boolean
language sql security definer set search_path = ''
as $$ select privado.salvar_simples_do_cliente(p_cliente, p_c_ativ_sn, p_aliquotas); $$;
create function public.pedir_reanalise(p_nota uuid, p_cliente uuid, p_competencia date, p_id_requisicao text) returns integer
language sql security definer set search_path = ''
as $$ select privado.pedir_reanalise(p_nota, p_cliente, p_competencia, p_id_requisicao); $$;

comment on function public.corrigir_causa(uuid) is 'rpc: baixa as pendências abertas da causa como corrigidas (004)';
comment on function public.ignorar_causa(uuid, public.motivo_ignorar) is 'rpc: ignora a causa inteira, com motivo da lista (004)';
comment on function public.reabrir_causa(uuid) is 'rpc: reabre as pendências corrigidas ou ignoradas da causa (004)';
comment on function public.corrigir_pendencia(uuid) is 'rpc: baixa uma pendência como corrigida (004)';
comment on function public.ignorar_pendencia(uuid, public.motivo_ignorar) is 'rpc: ignora uma pendência, com motivo da lista (004)';
comment on function public.reabrir_pendencia(uuid) is 'rpc: reabre uma pendência corrigida ou ignorada (004)';
comment on function public.ignorar_nota_faltando(uuid, public.motivo_nota_faltando) is 'rpc: ignora o aviso de nota faltando (004)';
comment on function public.salvar_simples_do_cliente(uuid, text, jsonb) is 'rpc: grava a atividade e as alíquotas do Simples do cliente (004)';
comment on function public.pedir_reanalise(uuid, uuid, date, text) is 'rpc: enfileira a reanálise de uma nota ou das notas de um cliente (004)';

revoke all on function public.corrigir_causa(uuid), public.ignorar_causa(uuid, public.motivo_ignorar),
  public.reabrir_causa(uuid), public.corrigir_pendencia(uuid), public.ignorar_pendencia(uuid, public.motivo_ignorar),
  public.reabrir_pendencia(uuid), public.ignorar_nota_faltando(uuid, public.motivo_nota_faltando),
  public.salvar_simples_do_cliente(uuid, text, jsonb), public.pedir_reanalise(uuid, uuid, date, text)
  from public, anon;
grant execute on function public.corrigir_causa(uuid), public.ignorar_causa(uuid, public.motivo_ignorar),
  public.reabrir_causa(uuid), public.corrigir_pendencia(uuid), public.ignorar_pendencia(uuid, public.motivo_ignorar),
  public.reabrir_pendencia(uuid), public.ignorar_nota_faltando(uuid, public.motivo_nota_faltando),
  public.salvar_simples_do_cliente(uuid, text, jsonb), public.pedir_reanalise(uuid, uuid, date, text)
  to authenticated;
