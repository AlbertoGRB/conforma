-- Spec 006 · Funções do detalhe da nota e do aviso. A lógica mora em `privado.*`; o wrapper de `public`
-- é `security definer`, com `set search_path = ''` e comentário `rpc:`. As do worker são só do service_role.
-- Esta migração só lê as tabelas da análise (`causa`, `pendencia`, `nota`); não chama função da 004.

/* ---------- Dados da nota (projeção segura de nota.lida) ---------- */

create function privado.dados_da_nota(p_nota uuid)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  alvo public.nota;
  l jsonb;
  quem uuid := (select auth.uid());
  regime text;
  xml_ok boolean;
begin
  select * into alvo from public.nota n where n.id = p_nota;
  if not found
     or not privado.tem_papel(alvo.escritorio_id, array['dono', 'analista', 'leitura']::public.papel[]) then
    return null;
  end if;

  -- Uma `nota.vista` por pessoa e nota a cada 15 minutos; sem detalhe nenhum.
  if not exists (
    select 1 from public.evento_auditoria e
    where e.escritorio_id = alvo.escritorio_id and e.usuario_id = quem and e.acao = 'nota.vista'
      and e.alvo_id = alvo.id and e.criado_em > now() - interval '15 minutes'
  ) then
    insert into public.evento_auditoria (escritorio_id, usuario_id, acao, alvo_tipo, alvo_id)
    values (alvo.escritorio_id, quem, 'nota.vista', 'nota', alvo.id);
  end if;

  l := alvo.lida;
  regime := case
    when l #>> '{emitente,crt}' in ('1', '2') then 'simples'
    when l #>> '{emitente,crt}' = '3' then 'normal'
    when l #>> '{emitente,crt}' = '4' then 'mei'
    when l #>> '{emitente,simples}' = 'true' then 'simples'
    when l #>> '{emitente,simples}' = 'false' then 'normal'
    else 'nao_informado'
  end;
  xml_ok := alvo.caminho_xml is not null and alvo.xml_apagado_em is null;

  return jsonb_build_object(
    'notaId', alvo.id,
    'ambiente', l -> 'ambiente',
    'emitente', jsonb_build_object(
      'cnpj', l #> '{emitente,cnpj}',
      'razaoSocial', l #> '{emitente,razaoSocial}',
      'uf', l #> '{emitente,uf}',
      'municipioIbge', l #> '{emitente,municipioIbge}',
      'regime', regime),
    -- CPF nunca: a nota lida só guarda tipo, CNPJ, UF e município do destinatário
    'destinatario', jsonb_build_object(
      'tipo', l #> '{destinatario,tipo}',
      'cnpj', l #> '{destinatario,cnpj}',
      'uf', l #> '{destinatario,uf}',
      'municipioIbge', l #> '{destinatario,municipioIbge}'),
    'municipioFatoGerador', coalesce(l #> '{nfse,municipioPrestacao}', l #> '{emitente,municipioIbge}'),
    'itens', coalesce((
      select jsonb_agg(jsonb_build_object(
        'n', (i ->> 'n')::int,
        'descricao', case when alvo.modelo = 'nfse' then null else nullif(left(i ->> 'descricao', 300), '') end,
        'ncm', i -> 'ncm', 'nbs', i -> 'nbs', 'cfop', i -> 'cfop',
        'quantidade', i -> 'quantidade', 'unidade', i -> 'unidade',
        'cst', i -> 'cst', 'cClassTrib', i -> 'cClassTrib',
        'componentes', i -> 'componentes') order by (i ->> 'n')::int)
      from jsonb_array_elements(coalesce(l -> 'itens', '[]'::jsonb)) i), '[]'::jsonb),
    'nfse', case when alvo.modelo = 'nfse' then nullif(l -> 'nfse', 'null'::jsonb) end,
    'danfse', jsonb_build_object(
      'disponivel', alvo.modelo = 'nfse' and xml_ok,
      'motivo', case when alvo.modelo <> 'nfse' then 'nao_e_nfse' when not xml_ok then 'xml_apagado' end,
      'situacao', case when alvo.situacao = 'cancelada' then 'cancelada' else 'valida' end,
      'xmlApagadoEm', alvo.xml_apagado_em)
  );
end;
$$;

create function privado.registrar_cpf_exibido(p_nota uuid)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  alvo public.nota;
begin
  select * into alvo from public.nota n where n.id = p_nota;
  if not found or not privado.tem_papel(alvo.escritorio_id, array['dono', 'analista']::public.papel[]) then
    return false;
  end if;
  insert into public.evento_auditoria (escritorio_id, usuario_id, acao, alvo_tipo, alvo_id)
  values (alvo.escritorio_id, (select auth.uid()), 'nota.cpf_exibido', 'nota', alvo.id);
  return true;
end;
$$;

/* ---------- Contexto do aviso ---------- */

-- Um item do aviso: a causa, o número de notas abertas, as 8 primeiras, o valor em jogo e o que a IA pode ver.
create function privado.item_do_aviso(c public.causa, p_notas uuid[])
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  total integer;
  pendencias integer;
  valor text;
  notas jsonb;
  recente public.pendencia;
  nota_recente public.nota;
  descricao text;
begin
  select count(distinct p.nota_id), count(*),
         case when count(p.impacto_centavos) > 0 then (sum(p.impacto_centavos)::numeric / 100)::numeric(20, 2)::text end
    into total, pendencias, valor
    from public.pendencia p
    where p.causa_id = c.id and p.situacao = 'aberta' and (p_notas is null or p.nota_id = any(p_notas));

  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'modelo', x.modelo, 'numero', x.numero)
           order by x.emitida_em, x.numero, x.id), '[]'::jsonb)
    into notas
    from (
      select n.id, n.modelo, n.numero, n.emitida_em from public.nota n
      where n.id in (
        select p.nota_id from public.pendencia p
        where p.causa_id = c.id and p.situacao = 'aberta' and (p_notas is null or p.nota_id = any(p_notas)))
      order by n.emitida_em, n.numero, n.id
      limit 8
    ) x;

  select * into recente from public.pendencia p
    where p.causa_id = c.id and p.situacao = 'aberta' and (p_notas is null or p.nota_id = any(p_notas))
    order by p.detectada_em desc, p.id limit 1;
  if found and recente.item > 0 then
    select * into nota_recente from public.nota n where n.id = recente.nota_id;
    if nota_recente.modelo <> 'nfse' then
      select left(i ->> 'descricao', 300) into descricao
        from jsonb_array_elements(coalesce(nota_recente.lida -> 'itens', '[]'::jsonb)) i
        where (i ->> 'n')::int = recente.item limit 1;
    end if;
  end if;

  return jsonb_build_object(
    'causaId', c.id, 'codigo', c.codigo, 'notasTotal', total, 'notas', notas,
    'pendenciasAbertas', pendencias, 'valorEmJogo', valor,
    'ncm', recente.dados ->> 'ncm', 'nbs', recente.dados ->> 'nbs',
    'descricao', nullif(descricao, ''));
end;
$$;

create function privado.contexto_do_aviso(p_cliente uuid, p_contato uuid, p_itens jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  cli public.cliente;
  con public.contato_cliente;
  esc public.escritorio;
  wa public.whatsapp_escritorio;
  entrada jsonb;
  causa_alvo public.causa;
  notas_filtro uuid[];
  itens jsonb := '[]'::jsonb;
  vistas uuid[] := '{}';
begin
  select * into cli from public.cliente c where c.id = p_cliente;
  if not found or not privado.tem_papel(cli.escritorio_id, array['dono', 'analista']::public.papel[]) then
    return null;
  end if;
  select * into con from public.contato_cliente c
    where c.id = p_contato and c.cliente_id = cli.id and c.escritorio_id = cli.escritorio_id;
  if not found then
    return null;
  end if;
  if jsonb_typeof(p_itens) is distinct from 'array' then
    raise exception 'itens_invalidos' using errcode = '22023';
  end if;
  if jsonb_array_length(p_itens) not between 1 and 5 then
    raise exception 'itens_invalidos' using errcode = '22023';
  end if;

  for entrada in select e from jsonb_array_elements(p_itens) e loop
    select * into causa_alvo from public.causa c
      where c.id = (entrada ->> 'causaId')::uuid and c.cliente_id = cli.id and c.escritorio_id = cli.escritorio_id;
    if not found then
      return null;
    end if;
    if causa_alvo.id = any(vistas) then
      raise exception 'itens_invalidos' using errcode = '22023';
    end if;
    vistas := vistas || causa_alvo.id;
    notas_filtro := case
      when jsonb_typeof(entrada -> 'notaIds') = 'array'
        then array(select jsonb_array_elements_text(entrada -> 'notaIds')::uuid)
    end;
    itens := itens || jsonb_build_array(privado.item_do_aviso(causa_alvo, notas_filtro));
  end loop;

  select * into esc from public.escritorio e where e.id = cli.escritorio_id;
  select * into wa from public.whatsapp_escritorio w where w.escritorio_id = cli.escritorio_id;

  return jsonb_build_object(
    'escritorioId', cli.escritorio_id,
    'cliente', jsonb_build_object('id', cli.id, 'nome', coalesce(cli.nome_fantasia, cli.razao_social),
      'situacao', cli.situacao),
    'escritorio', jsonb_build_object('nome', coalesce(esc.nome_fantasia, esc.nome)),
    'contato', jsonb_build_object('id', con.id, 'nome', con.nome, 'recebeAvisos', con.recebe_avisos,
      'temTelefone', con.telefone is not null, 'temEmail', con.email is not null,
      'canalPreferido', con.canal_preferido),
    'whatsapp', jsonb_build_object('conectado', coalesce(wa.situacao = 'conectado', false),
      'canalDeAtendimento', nullif(btrim(coalesce(wa.canal_atendimento, '')), '')),
    'itens', itens);
end;
$$;

create function privado.avisadas_recentemente(p_contato uuid, p_itens jsonb)
returns integer
language plpgsql
stable
set search_path = ''
as $$
declare
  con public.contato_cliente;
  total integer;
begin
  select * into con from public.contato_cliente c where c.id = p_contato;
  if not found or not privado.tem_papel(con.escritorio_id, array['dono', 'analista']::public.papel[]) then
    return null;
  end if;
  if jsonb_typeof(p_itens) is distinct from 'array' then
    raise exception 'itens_invalidos' using errcode = '22023';
  end if;
  if jsonb_array_length(p_itens) not between 1 and 5 then
    raise exception 'itens_invalidos' using errcode = '22023';
  end if;

  -- Pendência aberta, hoje pedida a este contato e já detectada quando o aviso foi pedido.
  select count(distinct p.id)::int into total
    from jsonb_array_elements(p_itens) e
    join public.pendencia p
      on p.causa_id = (e ->> 'causaId')::uuid and p.escritorio_id = con.escritorio_id and p.situacao = 'aberta'
     and (jsonb_typeof(e -> 'notaIds') is distinct from 'array'
          or p.nota_id in (select jsonb_array_elements_text(e -> 'notaIds')::uuid))
    where exists (
      select 1 from public.aviso a
      join public.aviso_item ai on ai.aviso_id = a.id
      where a.contato_id = con.id and a.situacao <> 'falhou' and a.criado_em > now() - interval '24 hours'
        and ai.causa_id = p.causa_id and p.detectada_em <= a.criado_em
        and (ai.nota_ids is null or p.nota_id = any(ai.nota_ids)));
  return total;
end;
$$;

/* ---------- Criar o aviso ---------- */

create function privado.criar_aviso(
  p_cliente uuid, p_contato uuid, p_canal public.canal_mensagem, p_assunto text, p_texto text,
  p_origem text, p_editado boolean, p_modelo text, p_motivo_reserva text, p_itens jsonb, p_id_requisicao text
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  cli public.cliente;
  ctx jsonb;
  novo uuid;
  item jsonb;
  entrada jsonb;
  pode_whatsapp boolean;
  pode_email boolean;
  canal_possivel boolean;
begin
  select * into cli from public.cliente c where c.id = p_cliente;
  if not found or not privado.tem_papel(cli.escritorio_id, array['dono', 'analista']::public.papel[]) then
    return null;
  end if;

  -- Replay da mesma requisição devolve o mesmo aviso, mesmo que o contato tenha mudado no meio.
  select a.id into novo from public.aviso a
    where a.escritorio_id = cli.escritorio_id and a.id_requisicao = p_id_requisicao;
  if found then
    return novo;
  end if;

  ctx := privado.contexto_do_aviso(p_cliente, p_contato, p_itens);
  if ctx is null then
    return null;
  end if;

  if ctx #>> '{cliente,situacao}' <> 'ativo' then
    raise exception 'cliente_inativo' using errcode = 'P0001';
  end if;
  if ctx #>> '{contato,recebeAvisos}' <> 'true' then
    raise exception 'contato_nao_recebe_avisos' using errcode = 'P0001';
  end if;
  pode_whatsapp := ctx #>> '{whatsapp,conectado}' = 'true' and ctx #>> '{contato,temTelefone}' = 'true';
  pode_email := ctx #>> '{contato,temEmail}' = 'true';
  canal_possivel := pode_whatsapp or pode_email;
  if not canal_possivel then
    raise exception 'contato_sem_canal' using errcode = 'P0001';
  end if;
  for item in select i from jsonb_array_elements(ctx -> 'itens') i loop
    if (item ->> 'pendenciasAbertas')::int = 0 then
      raise exception 'nada_para_avisar' using errcode = 'P0001';
    end if;
  end loop;

  insert into public.aviso (escritorio_id, cliente_id, contato_id, canal_pedido, assunto, texto, origem_texto,
    editado, modelo, motivo_reserva, id_requisicao, criado_por)
  values (cli.escritorio_id, cli.id, p_contato, p_canal, p_assunto, p_texto, p_origem, p_editado,
    left(p_modelo, 100), left(p_motivo_reserva, 100), p_id_requisicao, (select auth.uid()))
  on conflict (escritorio_id, id_requisicao) do nothing
  returning id into novo;
  if novo is null then
    select a.id into novo from public.aviso a
      where a.escritorio_id = cli.escritorio_id and a.id_requisicao = p_id_requisicao;
    return novo;
  end if;

  for entrada in select e from jsonb_array_elements(p_itens) e loop
    select i into item from jsonb_array_elements(ctx -> 'itens') i where i ->> 'causaId' = entrada ->> 'causaId';
    insert into public.aviso_item (aviso_id, causa_id, escritorio_id, codigo, notas_total, nota_ids)
    values (novo, (entrada ->> 'causaId')::uuid, cli.escritorio_id, item ->> 'codigo',
      (item ->> 'notasTotal')::int,
      case when jsonb_typeof(entrada -> 'notaIds') = 'array'
        then array(select jsonb_array_elements_text(entrada -> 'notaIds')::uuid) end);
  end loop;

  -- Trilha sem nome, texto nem valor.
  insert into public.evento_auditoria (escritorio_id, usuario_id, acao, alvo_tipo, alvo_id, detalhes)
  values (cli.escritorio_id, (select auth.uid()), 'aviso.pedido', 'aviso', novo,
    jsonb_build_object('canal', p_canal, 'itens', jsonb_array_length(p_itens), 'origem', p_origem,
      'editado', p_editado));

  perform public.fila_enviar('avisos', jsonb_build_object(
    'avisoId', novo, 'escritorioId', cli.escritorio_id, 'idRequisicao', p_id_requisicao));
  return novo;
end;
$$;

/* ---------- Histórico ---------- */

create function privado.aviso_como_json(a public.aviso)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', a.id,
    'clienteId', a.cliente_id,
    'clienteNome', (select coalesce(c.nome_fantasia, c.razao_social) from public.cliente c where c.id = a.cliente_id),
    'contatoId', a.contato_id,
    'contatoNome', (select c.nome from public.contato_cliente c where c.id = a.contato_id),
    'situacao', case a.situacao
      when 'pedido' then 'pedido'
      when 'falhou' then 'falhou'
      else coalesce((select m.situacao::text from public.mensagem m where m.id = a.mensagem_id), 'descartada')
    end,
    'motivoDaFalha', a.motivo_falha,
    'canalPedido', a.canal_pedido,
    'canal', (select m.canal from public.mensagem m where m.id = a.mensagem_id),
    'destinoMascarado', (select m.destino_mascarado from public.mensagem m where m.id = a.mensagem_id),
    'origemDoTexto', a.origem_texto,
    'editado', a.editado,
    'modelo', a.modelo,
    'itens', coalesce((
      select jsonb_agg(jsonb_build_object('causaId', ai.causa_id, 'codigo', ai.codigo,
        'notasTotal', ai.notas_total, 'escopo', case when ai.nota_ids is null then 'causa' else 'notas' end)
        order by ai.codigo, ai.causa_id)
      from public.aviso_item ai where ai.aviso_id = a.id), '[]'::jsonb),
    'pedidoPor', jsonb_build_object(
      'usuarioId', a.criado_por,
      'nome', coalesce((select mb.nome_exibicao from public.membro mb
        where mb.escritorio_id = a.escritorio_id and mb.usuario_id = a.criado_por), 'Pessoa removida')),
    'criadoEm', a.criado_em,
    'agendadaPara', (select m.agendada_para from public.mensagem m where m.id = a.mensagem_id),
    'enviadaEm', (select m.enviada_em from public.mensagem m where m.id = a.mensagem_id)
  );
$$;

create function privado.listar_avisos(
  p_cliente uuid, p_causa uuid, p_nota uuid, p_situacao text, p_pagina integer, p_por_pagina integer
)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  limite integer := least(greatest(coalesce(p_por_pagina, 20), 1), 100);
  deslocamento integer := (greatest(coalesce(p_pagina, 1), 1) - 1) * least(greatest(coalesce(p_por_pagina, 20), 1), 100);
  total integer;
  itens jsonb;
begin
  with filtrados as (
    select a.id, a.criado_em from public.aviso a
      left join public.mensagem m on m.id = a.mensagem_id
      where a.escritorio_id in (
          select mb.escritorio_id from public.membro mb
          where mb.usuario_id = (select auth.uid()) and mb.papel in ('dono', 'analista'))
        and (p_cliente is null or a.cliente_id = p_cliente)
        and (p_causa is null or exists (
          select 1 from public.aviso_item ai where ai.aviso_id = a.id and ai.causa_id = p_causa))
        and (p_nota is null or exists (
          select 1 from public.aviso_item ai where ai.aviso_id = a.id
            and (p_nota = any(ai.nota_ids)
                 or (ai.nota_ids is null and exists (
                   select 1 from public.pendencia p
                   where p.causa_id = ai.causa_id and p.nota_id = p_nota and p.detectada_em <= a.criado_em)))))
        and (p_situacao is null or p_situacao = case a.situacao
          when 'pedido' then 'pedido'
          when 'falhou' then 'falhou'
          else coalesce(m.situacao::text, 'descartada') end)
  ),
  pagina as (
    select f.id from filtrados f order by f.criado_em desc, f.id limit limite offset deslocamento
  )
  select (select count(*)::int from filtrados),
         coalesce((select jsonb_agg(privado.aviso_como_json(x) order by x.criado_em desc, x.id)
                   from public.aviso x where x.id in (select id from pagina)), '[]'::jsonb)
    into total, itens;
  return jsonb_build_object('total', total, 'itens', itens);
end;
$$;

create function privado.detalhe_do_aviso(p_aviso uuid)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  a public.aviso;
  texto_enviado text;
begin
  select * into a from public.aviso x where x.id = p_aviso;
  if not found or not privado.tem_papel(a.escritorio_id, array['dono', 'analista']::public.papel[]) then
    return null;
  end if;
  -- Pedido ainda não enviado: o texto está no aviso; depois, na mensagem (nulo após 90 dias).
  texto_enviado := case
    when a.mensagem_id is not null then (select m.texto from public.mensagem m where m.id = a.mensagem_id)
    else a.texto
  end;
  return privado.aviso_como_json(a) || jsonb_build_object('texto', texto_enviado);
end;
$$;

/* ---------- Wrappers de public (a pessoa) ---------- */

create function public.dados_da_nota(p_nota uuid)
returns jsonb language sql security definer set search_path = ''
as $$ select privado.dados_da_nota(p_nota); $$;

create function public.registrar_cpf_exibido(p_nota uuid)
returns boolean language sql security definer set search_path = ''
as $$ select privado.registrar_cpf_exibido(p_nota); $$;

create function public.contexto_do_aviso(p_cliente uuid, p_contato uuid, p_itens jsonb)
returns jsonb language sql security definer set search_path = ''
as $$ select privado.contexto_do_aviso(p_cliente, p_contato, p_itens); $$;

create function public.avisadas_recentemente(p_contato uuid, p_itens jsonb)
returns integer language sql security definer set search_path = ''
as $$ select privado.avisadas_recentemente(p_contato, p_itens); $$;

create function public.criar_aviso(
  p_cliente uuid, p_contato uuid, p_canal public.canal_mensagem, p_assunto text, p_texto text,
  p_origem text, p_editado boolean, p_modelo text, p_motivo_reserva text, p_itens jsonb, p_id_requisicao text
)
returns uuid language sql security definer set search_path = ''
as $$ select privado.criar_aviso(p_cliente, p_contato, p_canal, p_assunto, p_texto, p_origem, p_editado,
  p_modelo, p_motivo_reserva, p_itens, p_id_requisicao); $$;

create function public.listar_avisos(
  p_cliente uuid, p_causa uuid, p_nota uuid, p_situacao text, p_pagina integer, p_por_pagina integer
)
returns jsonb language sql security definer set search_path = ''
as $$ select privado.listar_avisos(p_cliente, p_causa, p_nota, p_situacao, p_pagina, p_por_pagina); $$;

create function public.detalhe_do_aviso(p_aviso uuid)
returns jsonb language sql security definer set search_path = ''
as $$ select privado.detalhe_do_aviso(p_aviso); $$;

/* ---------- O que o worker lê e grava (só service_role) ---------- */

create function public.contexto_do_envio_do_aviso(p_aviso uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'avisoId', a.id, 'escritorioId', a.escritorio_id, 'situacao', a.situacao, 'mensagemId', a.mensagem_id,
    'contatoId', a.contato_id, 'canalPedido', a.canal_pedido, 'assunto', a.assunto, 'texto', a.texto)
  from public.aviso a where a.id = p_aviso;
$$;

create function public.mensagem_do_aviso(p_aviso uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.id from public.aviso a
  join public.mensagem m on m.escritorio_id = a.escritorio_id and m.tipo = 'aviso_cliente'
    and m.chave_deduplicacao = 'aviso:' || a.id::text
  where a.id = p_aviso
  order by m.criada_em limit 1;
$$;

create function public.ligar_aviso_a_mensagem(p_aviso uuid, p_mensagem uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.aviso;
begin
  select * into a from public.aviso x where x.id = p_aviso for update;
  if not found or not exists (
    select 1 from public.mensagem m where m.id = p_mensagem and m.escritorio_id = a.escritorio_id) then
    return false;
  end if;
  if a.situacao = 'enfileirado' then
    return a.mensagem_id = p_mensagem;
  end if;
  update public.aviso set mensagem_id = p_mensagem, situacao = 'enfileirado', enfileirado_em = now(),
    texto = null, motivo_falha = null
  where id = p_aviso;
  return true;
end;
$$;

create function public.marcar_aviso_falhou(p_aviso uuid, p_motivo text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.aviso set situacao = 'falhou', motivo_falha = p_motivo, texto = null
  where id = p_aviso and situacao = 'pedido';
  return found;
end;
$$;

-- A varredura: avisos `pedido` há mais de 2 minutos, do mais antigo para o mais novo.
create function public.avisos_sem_mensagem(p_limite integer default 100)
returns table (aviso_id uuid, escritorio_id uuid, id_requisicao text, criado_em timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.escritorio_id, a.id_requisicao, a.criado_em from public.aviso a
  where a.situacao = 'pedido' and a.criado_em < now() - interval '2 minutes'
  order by a.criado_em limit least(greatest(p_limite, 1), 500);
$$;

/* ---------- Acesso ---------- */

revoke all on function privado.dados_da_nota(uuid), privado.registrar_cpf_exibido(uuid),
  privado.item_do_aviso(public.causa, uuid[]), privado.contexto_do_aviso(uuid, uuid, jsonb),
  privado.avisadas_recentemente(uuid, jsonb),
  privado.criar_aviso(uuid, uuid, public.canal_mensagem, text, text, text, boolean, text, text, jsonb, text),
  privado.aviso_como_json(public.aviso),
  privado.listar_avisos(uuid, uuid, uuid, text, integer, integer), privado.detalhe_do_aviso(uuid)
  from public, anon, authenticated;

revoke all on function public.dados_da_nota(uuid), public.registrar_cpf_exibido(uuid),
  public.contexto_do_aviso(uuid, uuid, jsonb), public.avisadas_recentemente(uuid, jsonb),
  public.criar_aviso(uuid, uuid, public.canal_mensagem, text, text, text, boolean, text, text, jsonb, text),
  public.listar_avisos(uuid, uuid, uuid, text, integer, integer), public.detalhe_do_aviso(uuid)
  from public, anon;
grant execute on function public.dados_da_nota(uuid), public.registrar_cpf_exibido(uuid),
  public.contexto_do_aviso(uuid, uuid, jsonb), public.avisadas_recentemente(uuid, jsonb),
  public.criar_aviso(uuid, uuid, public.canal_mensagem, text, text, text, boolean, text, text, jsonb, text),
  public.listar_avisos(uuid, uuid, uuid, text, integer, integer), public.detalhe_do_aviso(uuid)
  to authenticated;

revoke all on function public.contexto_do_envio_do_aviso(uuid), public.mensagem_do_aviso(uuid),
  public.ligar_aviso_a_mensagem(uuid, uuid), public.marcar_aviso_falhou(uuid, text),
  public.avisos_sem_mensagem(integer) from public, anon, authenticated;
grant execute on function public.contexto_do_envio_do_aviso(uuid), public.mensagem_do_aviso(uuid),
  public.ligar_aviso_a_mensagem(uuid, uuid), public.marcar_aviso_falhou(uuid, text),
  public.avisos_sem_mensagem(integer) to service_role;

comment on function public.dados_da_nota(uuid) is 'rpc: projeção segura de nota.lida, com registro de nota.vista (006)';
comment on function public.registrar_cpf_exibido(uuid) is 'rpc: registra na trilha que a pessoa pediu para ver o CPF no DANFSe (006)';
comment on function public.contexto_do_aviso(uuid, uuid, jsonb) is 'rpc: cliente, contato, causas e pendências abertas para montar o aviso (006)';
comment on function public.avisadas_recentemente(uuid, jsonb) is 'rpc: pendências já avisadas a este contato nas últimas 24 horas (006)';
comment on function public.criar_aviso(uuid, uuid, public.canal_mensagem, text, text, text, boolean, text, text, jsonb, text)
  is 'rpc: grava o aviso, audita e envia à fila avisos na mesma transação (006)';
comment on function public.listar_avisos(uuid, uuid, uuid, text, integer, integer) is 'rpc: histórico de avisos com a situação da mensagem (006)';
comment on function public.detalhe_do_aviso(uuid) is 'rpc: o aviso e o texto enviado, nulo depois de 90 dias (006)';
