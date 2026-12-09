-- Spec 013 · Funções do resumo da manhã: montagem dos fatos (respeita responsável e papel), preferências,
-- idempotência por pessoa e dia, token de descadastro de uso único e limpeza dos 90 dias.

/* ---------- Os fatos de uma pessoa num dia ---------- */

-- A lógica fica em `privado`; os dois wrappers públicos só escolhem de quem é o resumo.
-- Cada pessoa vê os clientes de que é responsável; o dono vê também os sem responsável e só ele vê
-- os itens de conta. A mesma regra de `escopoDoResumo` em @conforma/dominio/resumo.
create function privado.montar_resumo(p_escritorio uuid, p_usuario uuid, p_dia date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_papel public.papel;
  v_dono boolean;
  v_desde timestamptz;
  v_novas jsonb;
  v_causas jsonb;
  v_faltando integer;
  v_sem_nota integer;
  v_avisos integer;
  v_conta jsonb := null;
  v_situacao public.situacao_conta;
  v_assinatura public.assinatura%rowtype;
  v_atraso integer;
  v_dias integer := null;
begin
  select m.papel into v_papel from public.membro m
  where m.escritorio_id = p_escritorio and m.usuario_id = p_usuario;
  if v_papel is null then
    return null;
  end if;
  v_dono := v_papel = 'dono';

  -- "Novo" é o que chegou depois do último resumo anterior a este dia; sem ele, desde o dia útil anterior.
  select max(r.criado_em) into v_desde from public.resumo_da_manha r
  where r.escritorio_id = p_escritorio and r.usuario_id = p_usuario and r.dia < p_dia;
  v_desde := coalesce(v_desde,
    (p_dia - case extract(isodow from p_dia)::int when 1 then 3 else 1 end)::timestamp
      at time zone 'America/Sao_Paulo');

  with escopo as (
    select c.id as cliente_id from public.cliente c
    where c.escritorio_id = p_escritorio and c.situacao = 'ativo'
      and (c.responsavel_id = p_usuario or (v_dono and c.responsavel_id is null))
  ),
  -- causas abertas com pendência detectada depois de `v_desde`
  novas as (
    select ca.id as causa_id, ca.cliente_id, cl.razao_social as cliente_nome, cl.regime as cliente_regime, ca.codigo,
           ca.severidade as gravidade, ca.notas_abertas
    from public.causa ca
    join public.cliente cl on cl.id = ca.cliente_id
    where ca.escritorio_id = p_escritorio and ca.situacao = 'aberta' and not ca.simulado
      and ca.cliente_id in (select cliente_id from escopo)
      and exists (
        select 1 from public.pendencia p
        where p.causa_id = ca.id and p.situacao = 'aberta' and not p.simulado
          and p.detectada_em >= v_desde)
  ),
  -- as três que mais resolvem: gravidade primeiro, depois quantas notas o ajuste resolve
  melhores as (
    select * from novas order by gravidade, notas_abertas desc, causa_id limit 3
  )
  select
    jsonb_build_object(
      'bloqueia', (select count(*) from novas where gravidade = 'bloqueia'),
      'corrigir', (select count(*) from novas where gravidade = 'corrigir'),
      'revisar', (select count(*) from novas where gravidade = 'revisar')),
    coalesce((select jsonb_agg(jsonb_build_object(
        'causaId', m.causa_id, 'clienteId', m.cliente_id, 'clienteNome', m.cliente_nome,
        'clienteRegime', m.cliente_regime,
        'codigo', m.codigo, 'gravidade', m.gravidade, 'notasAbertas', m.notas_abertas)
      order by m.gravidade, m.notas_abertas desc, m.causa_id) from melhores m), '[]'),
    (select count(*)::int from public.nota_faltando f
      where f.escritorio_id = p_escritorio and f.situacao = 'aberta' and f.tipo = 'numeracao'
        and f.cliente_id in (select cliente_id from escopo)),
    (select count(*)::int from public.nota_faltando f
      where f.escritorio_id = p_escritorio and f.situacao = 'aberta' and f.tipo = 'cliente_sem_nota'
        and f.cliente_id in (select cliente_id from escopo)),
    (select count(*)::int from public.aviso a
      where a.escritorio_id = p_escritorio and a.situacao = 'falhou' and a.criado_em >= v_desde
        and a.cliente_id in (select cliente_id from escopo))
  into v_novas, v_causas, v_faltando, v_sem_nota, v_avisos;

  if v_dono then
    v_situacao := privado.situacao_da_conta(p_escritorio);
    select * into v_assinatura from public.assinatura a where a.escritorio_id = p_escritorio;
    if v_situacao = 'teste' then
      v_dias := greatest(0, (v_assinatura.teste_ate at time zone 'America/Sao_Paulo')::date - p_dia);
    elsif v_situacao = 'atrasada' then
      select p_dia - min(c.vencimento) into v_atraso from public.cobranca c
      where c.escritorio_id = p_escritorio and c.situacao in ('pendente', 'vencida');
      v_dias := greatest(0, 8 - coalesce(v_atraso, 0));
    end if;
    v_conta := jsonb_build_object(
      'lotesEmQuarentena', (select count(*)::int from public.quarentena q
        where q.escritorio_id = p_escritorio and q.resolvido_em is null),
      'situacao', v_situacao,
      'diasRestantes', v_dias);
  end if;

  return jsonb_build_object(
    'dia', p_dia, 'papel', v_papel, 'desde', v_desde,
    'pendenciasNovas', v_novas, 'causas', v_causas,
    'notasFaltando', v_faltando, 'clientesSemNota', v_sem_nota,
    'avisosQueFalharam', v_avisos, 'conta', v_conta);
end;
$$;

revoke all on function privado.montar_resumo(uuid, uuid, date) from public, anon, authenticated;
grant execute on function privado.montar_resumo(uuid, uuid, date) to service_role;

-- A tela: o resumo de hoje de quem está logado, sempre pelas regras de acesso dele.
create function public.resumo_de_hoje(p_escritorio uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or p_escritorio not in (select privado.escritorios_do_usuario()) then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  return privado.montar_resumo(p_escritorio, (select auth.uid()),
    (now() at time zone 'America/Sao_Paulo')::date);
end;
$$;

-- O worker: o resumo de uma pessoa num dia.
create function public.montar_resumo_da_pessoa(p_escritorio uuid, p_usuario uuid, p_dia date)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$ select privado.montar_resumo(p_escritorio, p_usuario, p_dia); $$;

/* ---------- Quem recebe, no dia ---------- */

-- Membros de contas que ainda funcionam, sem resumo enviado hoje. Quem não escolheu nada recebe por
-- e-mail. Não devolve número de telefone: o Mensageiro resolve o destino sozinho.
create function public.destinatarios_do_resumo(p_dia date)
returns table (
  escritorio_id uuid, usuario_id uuid, papel public.papel,
  email_ligado boolean, whatsapp_ligado boolean, resumo_id uuid, texto text, origem_texto text)
language sql
stable
security definer
set search_path = ''
as $$
  select m.escritorio_id, m.usuario_id, m.papel,
    coalesce(pr.email_ligado, true), pr.whatsapp_aceite_em is not null, r.id, r.texto, r.origem_texto
  from public.membro m
  left join public.preferencia_resumo pr
    on pr.escritorio_id = m.escritorio_id and pr.usuario_id = m.usuario_id
  left join public.resumo_da_manha r
    on r.escritorio_id = m.escritorio_id and r.usuario_id = m.usuario_id and r.dia = p_dia
  where r.mensagem_id is null
    and privado.situacao_da_conta(m.escritorio_id) in ('teste', 'ativa', 'atrasada')
  order by m.escritorio_id, m.usuario_id;
$$;

-- Os canais da pessoa para o Mensageiro: só o que ela ligou. O e-mail vem do cadastro de login.
create function public.canais_do_resumo(p_escritorio uuid, p_usuario uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'email', case when coalesce(pr.email_ligado, true) then u.email::text end,
    'telefone', case when pr.whatsapp_aceite_em is not null then pr.whatsapp_telefone end)
  from public.membro m
  join auth.users u on u.id = m.usuario_id
  left join public.preferencia_resumo pr
    on pr.escritorio_id = m.escritorio_id and pr.usuario_id = m.usuario_id
  where m.escritorio_id = p_escritorio and m.usuario_id = p_usuario;
$$;

/* ---------- Gravar o resumo do dia (idempotente) ---------- */

create function public.gravar_resumo_do_dia(
  p_escritorio uuid, p_usuario uuid, p_dia date, p_texto text, p_origem text, p_modelo text, p_motivo text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  insert into public.resumo_da_manha (escritorio_id, usuario_id, dia, texto, origem_texto, modelo, motivo_reserva)
  values (p_escritorio, p_usuario, p_dia, p_texto, p_origem, p_modelo, p_motivo)
  on conflict (escritorio_id, usuario_id, dia) do nothing
  returning id into v_id;
  if v_id is null then
    select r.id into v_id from public.resumo_da_manha r
    where r.escritorio_id = p_escritorio and r.usuario_id = p_usuario and r.dia = p_dia;
  end if;
  return v_id;
end;
$$;

create function public.ligar_resumo_a_mensagem(p_resumo uuid, p_mensagem uuid)
returns boolean
language sql
security definer
set search_path = ''
as $$
  with feito as (
    update public.resumo_da_manha set mensagem_id = p_mensagem
    where id = p_resumo and exists (select 1 from public.mensagem m where m.id = p_mensagem)
    returning 1)
  select exists (select 1 from feito);
$$;

/* ---------- Preferências da própria pessoa ---------- */

-- Aqui a pessoa só liga ou desliga o e-mail e retira o número. O número entra por outro caminho:
-- pedir_codigo/confirmar_telefone (migração 200300), que só grava depois do código lido no próprio WhatsApp.
create function public.salvar_preferencia_do_resumo(
  p_escritorio uuid, p_email_ligado boolean, p_retirar_whatsapp boolean)
returns public.preferencia_resumo
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := (select auth.uid());
  v_nova public.preferencia_resumo;
begin
  if v_usuario is null or not exists (
    select 1 from public.membro m where m.escritorio_id = p_escritorio and m.usuario_id = v_usuario) then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;

  insert into public.preferencia_resumo as pr (escritorio_id, usuario_id, email_ligado, atualizada_em)
  values (p_escritorio, v_usuario, coalesce(p_email_ligado, true), now())
  on conflict (escritorio_id, usuario_id) do update set
    email_ligado = excluded.email_ligado,
    whatsapp_telefone = case when coalesce(p_retirar_whatsapp, false) then null else pr.whatsapp_telefone end,
    whatsapp_aceite_em = case when coalesce(p_retirar_whatsapp, false) then null else pr.whatsapp_aceite_em end,
    atualizada_em = now()
  returning * into v_nova;

  -- retirar o número também apaga um pedido de código que ainda esperava
  if coalesce(p_retirar_whatsapp, false) then
    delete from public.resumo_codigo_whatsapp where escritorio_id = p_escritorio and usuario_id = v_usuario;
  end if;
  return v_nova;
end;
$$;

/* ---------- Descadastro pelo link do e-mail ---------- */

create function public.criar_descadastro_do_resumo(
  p_escritorio uuid, p_usuario uuid, p_token_hash text, p_validade_dias integer)
returns boolean
language sql
security definer
set search_path = ''
as $$
  with criado as (
    insert into public.resumo_descadastro (token_hash, escritorio_id, usuario_id, expira_em)
    select p_token_hash, p_escritorio, p_usuario, now() + make_interval(days => p_validade_dias)
    where exists (select 1 from public.membro m where m.escritorio_id = p_escritorio and m.usuario_id = p_usuario)
    returning 1)
  select exists (select 1 from criado);
$$;

-- Vale uma vez: o `update` só acha o token ainda não usado e dentro da validade.
create function public.descadastrar_do_resumo(p_token_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token public.resumo_descadastro;
begin
  update public.resumo_descadastro set usado_em = now()
  where token_hash = p_token_hash and usado_em is null and expira_em > now()
  returning * into v_token;
  if not found then
    return false;
  end if;
  insert into public.preferencia_resumo as pr (escritorio_id, usuario_id, email_ligado)
  values (v_token.escritorio_id, v_token.usuario_id, false)
  on conflict (escritorio_id, usuario_id) do update set email_ligado = false, atualizada_em = now();
  return true;
end;
$$;

/* ---------- Retenção: o texto fica 90 dias, como o da mensagem ---------- */

create function public.apagar_resumos_antigos(p_dias integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_apagados integer;
begin
  delete from public.resumo_da_manha where criado_em < now() - make_interval(days => p_dias);
  get diagnostics v_apagados = row_count;
  delete from public.resumo_descadastro where expira_em < now() - interval '30 days';
  -- o código de confirmação some no dia seguinte ao vencimento, e o texto da mensagem que o levou em 1 hora
  delete from public.resumo_codigo_whatsapp where expira_em < now() - interval '1 day';
  update public.mensagem set texto = null, texto_apagado_em = now()
  where chave_deduplicacao like 'codigo-resumo-%' and texto_apagado_em is null
    and criada_em < now() - interval '1 hour';
  return v_apagados;
end;
$$;

/* ---------- Quem pode chamar o quê ---------- */

revoke all on function public.resumo_de_hoje(uuid), public.montar_resumo_da_pessoa(uuid, uuid, date),
  public.destinatarios_do_resumo(date), public.canais_do_resumo(uuid, uuid),
  public.gravar_resumo_do_dia(uuid, uuid, date, text, text, text, text),
  public.ligar_resumo_a_mensagem(uuid, uuid), public.salvar_preferencia_do_resumo(uuid, boolean, boolean),
  public.criar_descadastro_do_resumo(uuid, uuid, text, integer), public.descadastrar_do_resumo(text),
  public.apagar_resumos_antigos(integer)
  from public, anon, authenticated;

grant execute on function public.resumo_de_hoje(uuid), public.salvar_preferencia_do_resumo(uuid, boolean, boolean)
  to authenticated;
grant execute on function public.montar_resumo_da_pessoa(uuid, uuid, date),
  public.destinatarios_do_resumo(date), public.canais_do_resumo(uuid, uuid),
  public.gravar_resumo_do_dia(uuid, uuid, date, text, text, text, text),
  public.ligar_resumo_a_mensagem(uuid, uuid), public.criar_descadastro_do_resumo(uuid, uuid, text, integer),
  public.descadastrar_do_resumo(text), public.apagar_resumos_antigos(integer)
  to service_role;

comment on function public.resumo_de_hoje(uuid) is 'rpc: os fatos do resumo de hoje de quem está logado (013)';
comment on function public.salvar_preferencia_do_resumo(uuid, boolean, boolean) is 'rpc: e-mail do resumo da própria pessoa e retirada do número de WhatsApp (013)';
