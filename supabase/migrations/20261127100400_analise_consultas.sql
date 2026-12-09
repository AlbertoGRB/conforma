-- Spec 004 · Funções de leitura da análise (placar, causas, notas, detalhe e nota faltando).
-- Todas filtram por `escritorios_do_usuario()`: o que não é do escritório de quem chama não existe.
-- A lógica fica em `privado`; o wrapper `public` só repassa e leva o comentário `rpc:`.

/* ---------- Placar (definição única das métricas) ---------- */

create function privado.placar_dos_clientes(p_competencia date, p_cliente uuid, p_responsavel uuid)
returns table (
  cliente_id uuid, cliente_nome text, responsavel_id uuid,
  notas_conferidas integer, conformes integer, com_problema integer,
  abertas integer, corrigidas integer, ignoradas integer,
  bloqueia_apontadas integer, bloqueia_abertas integer,
  corrigir_apontadas integer, corrigir_abertas integer,
  revisar_apontadas integer, revisar_abertas integer,
  causas_abertas integer, nao_apuradas integer, simuladas integer, fora_da_reforma integer,
  sem_analise integer, notas_faltando integer,
  valor_em_jogo_centavos bigint, valor_em_jogo_2027_centavos bigint, valor_conferido numeric,
  avaliacao_corrigidas integer, avaliacao_discordancia integer, avaliacao_abertas integer)
language sql
stable
security definer
set search_path = ''
as $$
  with nt as (
    select n.id, n.cliente_id, aa.resultado, aa.primeira_conclusiva, aa.simulado,
           coalesce((n.lida->'totais'->>'vIBS')::numeric, 0) + coalesce((n.lida->'totais'->>'vCBS')::numeric, 0) as destacado
    from public.nota n
    left join public.analise_atual aa on aa.nota_id = n.id
    where n.situacao = 'lida'
      and n.escritorio_id in (select privado.escritorios_do_usuario())
      and (p_cliente is null or n.cliente_id = p_cliente)
      and (p_competencia is null or n.competencia = date_trunc('month', p_competencia)::date)
  ),
  por_nota as (
    select p.nota_id,
           bool_or(p.situacao = 'aberta') as tem_aberta,
           bool_or(p.situacao = 'ignorada') as tem_ignorada,
           bool_or(p.situacao = 'corrigida') as tem_corrigida,
           bool_or(p.situacao in ('corrigida', 'obsoleta')) as tem_corrigida_ou_obsoleta
    from public.pendencia p
    where p.nota_id in (select id from nt)
    group by p.nota_id
  ),
  notas as (
    select nt.cliente_id,
      count(*) filter (where nt.primeira_conclusiva is not null and nt.resultado is distinct from 'fora_da_reforma')::int as conferidas,
      count(*) filter (where nt.primeira_conclusiva = 'conforme' and nt.resultado is distinct from 'fora_da_reforma')::int as conformes,
      count(*) filter (where nt.primeira_conclusiva = 'com_pendencia' and nt.resultado is distinct from 'fora_da_reforma')::int as problema,
      count(*) filter (where pn.tem_aberta and nt.resultado is distinct from 'fora_da_reforma')::int as abertas,
      count(*) filter (where nt.primeira_conclusiva = 'com_pendencia' and not coalesce(pn.tem_aberta, false)
        and not coalesce(pn.tem_ignorada, false) and coalesce(pn.tem_corrigida_ou_obsoleta, false))::int as corrigidas,
      count(*) filter (where nt.primeira_conclusiva = 'com_pendencia' and not coalesce(pn.tem_aberta, false)
        and not coalesce(pn.tem_corrigida, false) and coalesce(pn.tem_ignorada, false))::int as ignoradas,
      count(*) filter (where nt.resultado = 'nao_apurado')::int as nao_apuradas,
      count(*) filter (where nt.simulado and nt.resultado is distinct from 'fora_da_reforma')::int as simuladas,
      count(*) filter (where nt.resultado = 'fora_da_reforma')::int as fora,
      count(*) filter (where nt.resultado is null)::int as sem_analise,
      coalesce(sum(nt.destacado) filter (where nt.primeira_conclusiva is not null and nt.resultado is distinct from 'fora_da_reforma'), 0) as conferido
    from nt left join por_nota pn on pn.nota_id = nt.id
    group by nt.cliente_id
  ),
  pend as (
    select p.cliente_id,
      count(distinct p.nota_id) filter (where p.severidade = 'bloqueia' and p.situacao in ('aberta', 'corrigida', 'ignorada'))::int as b_ap,
      count(distinct p.nota_id) filter (where p.severidade = 'bloqueia' and p.situacao = 'aberta')::int as b_ab,
      count(distinct p.nota_id) filter (where p.severidade = 'corrigir' and p.situacao in ('aberta', 'corrigida', 'ignorada'))::int as c_ap,
      count(distinct p.nota_id) filter (where p.severidade = 'corrigir' and p.situacao = 'aberta')::int as c_ab,
      count(distinct p.nota_id) filter (where p.severidade = 'revisar' and p.situacao in ('aberta', 'corrigida', 'ignorada'))::int as r_ap,
      count(distinct p.nota_id) filter (where p.severidade = 'revisar' and p.situacao = 'aberta')::int as r_ab,
      count(distinct p.causa_id) filter (where p.situacao = 'aberta')::int as causas,
      coalesce(sum(p.impacto_centavos) filter (where p.situacao = 'aberta' and not p.simulado), 0)::bigint as jogo,
      sum(p.impacto_2027_centavos) filter (where p.situacao = 'aberta')::bigint as jogo_2027,
      count(*) filter (where p.situacao = 'corrigida')::int as a_corrigidas,
      count(*) filter (where p.situacao = 'ignorada' and p.motivo_ignorar = 'erro_do_conforma')::int as a_discordancia,
      count(*) filter (where p.situacao = 'aberta')::int as a_abertas
    from public.pendencia p
    join nt on nt.id = p.nota_id and nt.resultado is distinct from 'fora_da_reforma'
    group by p.cliente_id
  )
  select c.id, c.razao_social, c.responsavel_id,
    coalesce(n.conferidas, 0), coalesce(n.conformes, 0), coalesce(n.problema, 0),
    coalesce(n.abertas, 0), coalesce(n.corrigidas, 0), coalesce(n.ignoradas, 0),
    coalesce(p.b_ap, 0), coalesce(p.b_ab, 0), coalesce(p.c_ap, 0), coalesce(p.c_ab, 0), coalesce(p.r_ap, 0), coalesce(p.r_ab, 0),
    coalesce(p.causas, 0), coalesce(n.nao_apuradas, 0), coalesce(n.simuladas, 0), coalesce(n.fora, 0),
    coalesce(n.sem_analise, 0),
    (select count(*)::int from public.nota_faltando f
      where f.cliente_id = c.id and f.situacao = 'aberta'
        and (p_competencia is null or f.tipo = 'numeracao' or f.competencia = date_trunc('month', p_competencia)::date)),
    coalesce(p.jogo, 0), p.jogo_2027, coalesce(n.conferido, 0),
    coalesce(p.a_corrigidas, 0), coalesce(p.a_discordancia, 0), coalesce(p.a_abertas, 0)
  from public.cliente c
  left join notas n on n.cliente_id = c.id
  left join pend p on p.cliente_id = c.id
  where c.escritorio_id in (select privado.escritorios_do_usuario())
    and (p_cliente is null or c.id = p_cliente)
    and (p_responsavel is null or c.responsavel_id = p_responsavel);
$$;

/* ---------- Causas ---------- */

create function privado.listar_causas(
  p_id uuid, p_situacao public.situacao_pendencia, p_severidade public.severidade_pendencia, p_codigo text,
  p_cliente uuid, p_responsavel uuid, p_competencia date, p_simulado boolean, p_ordem text,
  p_pagina integer, p_por_pagina integer)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with base as (
    select c.*, cl.razao_social as cliente_nome,
      coalesce((select sum(p.impacto_centavos) from public.pendencia p where p.causa_id = c.id and p.situacao = 'aberta'), 0)::bigint as jogo,
      (select sum(p.impacto_2027_centavos) from public.pendencia p where p.causa_id = c.id and p.situacao = 'aberta')::bigint as jogo_2027,
      (select count(distinct p.nota_id)::int from public.pendencia p where p.causa_id = c.id and p.situacao <> 'obsoleta') as notas_total,
      (select jsonb_build_object('declarado', p.declarado, 'motor', p.motor, 'unidade', p.unidade, 'dados', p.dados)
        from public.pendencia p where p.causa_id = c.id and p.situacao <> 'obsoleta'
        order by p.detectada_em desc limit 1) as exemplo
    from public.causa c
    join public.cliente cl on cl.id = c.cliente_id
    where c.escritorio_id in (select privado.escritorios_do_usuario())
      and (p_id is null or c.id = p_id)
      and (p_id is not null or c.situacao = p_situacao)
      and (p_severidade is null or c.severidade = p_severidade)
      and (p_codigo is null or c.codigo = p_codigo)
      and (p_cliente is null or c.cliente_id = p_cliente)
      and (p_responsavel is null or cl.responsavel_id = p_responsavel)
      and (p_simulado is null or c.simulado = p_simulado)
      and (p_competencia is null or exists (
        select 1 from public.pendencia p join public.nota n on n.id = p.nota_id
        where p.causa_id = c.id and n.competencia = date_trunc('month', p_competencia)::date))
  ), pagina as (
    select * from base
    order by
      case when p_ordem = 'valor' then jogo end desc nulls last,
      case when p_ordem = 'notas' then notas_abertas end desc nulls last,
      case when p_ordem = 'recentes' then ultima_emissao end desc nulls last,
      severidade, jogo desc, id
    limit greatest(p_por_pagina, 1) offset (greatest(p_pagina, 1) - 1) * greatest(p_por_pagina, 1)
  )
  select jsonb_build_object(
    'total', (select count(*) from base),
    'itens', coalesce((select jsonb_agg(jsonb_build_object(
      'id', id, 'clienteId', cliente_id, 'clienteNome', cliente_nome, 'codigo', codigo, 'severidade', severidade,
      'simulado', simulado, 'situacao', situacao, 'motivoParaIgnorar', motivo_ignorar,
      'notasAbertas', notas_abertas, 'notasTotal', notas_total, 'pendenciasAbertas', pendencias_abertas,
      'pendenciasTotal', pendencias_total, 'valorEmJogoCentavos', jogo, 'valorEmJogo2027Centavos', jogo_2027,
      'primeiraEmissao', primeira_emissao, 'ultimaEmissao', ultima_emissao, 'baixadaEm', baixada_em,
      'baixadaPor', baixada_por, 'exemplo', exemplo)
      order by
        case when p_ordem = 'valor' then jogo end desc nulls last,
        case when p_ordem = 'notas' then notas_abertas end desc nulls last,
        case when p_ordem = 'recentes' then ultima_emissao end desc nulls last,
        severidade, jogo desc, id) from pagina), '[]'));
$$;

create function privado.listar_pendencias_da_causa(p_causa uuid, p_situacao public.situacao_pendencia, p_pagina integer, p_por_pagina integer)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with base as (
    select p.*, n.numero, n.modelo, n.serie as nota_serie, n.emitida_em
    from public.pendencia p
    join public.nota n on n.id = p.nota_id
    where p.causa_id = p_causa
      and p.escritorio_id in (select privado.escritorios_do_usuario())
      and (p_situacao is null or p.situacao = p_situacao)
  ), pagina as (
    select * from base order by emitida_em desc, id
    limit greatest(p_por_pagina, 1) offset (greatest(p_pagina, 1) - 1) * greatest(p_por_pagina, 1)
  )
  select jsonb_build_object(
    'total', (select count(*) from base),
    'itens', coalesce((select jsonb_agg(jsonb_build_object(
      'id', id, 'causaId', causa_id, 'notaId', nota_id, 'clienteId', cliente_id,
      'nota', jsonb_build_object('id', nota_id, 'numero', numero, 'modelo', modelo, 'serie', nota_serie, 'emitidaEm', emitida_em),
      'codigo', codigo, 'severidade', severidade, 'item', item, 'campo', campo, 'situacao', situacao,
      'motivoParaIgnorar', motivo_ignorar, 'simulado', simulado, 'declarado', declarado, 'motor', motor,
      'unidade', unidade, 'impactoCentavos', impacto_centavos, 'impacto2027Centavos', impacto_2027_centavos,
      'dados', dados, 'detectadaEm', detectada_em, 'baixadaEm', baixada_em, 'baixadaPor', baixada_por)
      order by emitida_em desc, id) from pagina), '[]'));
$$;

/* ---------- Notas ---------- */

create function privado.listar_notas_analisadas(
  p_cliente uuid, p_competencia date, p_resultado text, p_motivo text, p_modelo public.modelo_nota,
  p_numero text, p_com_pendencia_aberta boolean, p_chave text, p_nota uuid, p_pagina integer, p_por_pagina integer)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with base as (
    select n.id, n.cliente_id, cl.razao_social as cliente_nome, n.modelo, n.numero, n.serie, n.chave,
           n.emitida_em, n.competencia, n.valor_total,
           coalesce(aa.resultado::text, 'sem_analise') as resultado,
           coalesce(aa.simulado, false) as simulado, coalesce(aa.pendencias_abertas, 0) as abertas,
           aa.pior_severidade,
           coalesce((select jsonb_agg(distinct m->>'motivo') from public.analise a, jsonb_array_elements(a.nao_apurado) m
             where a.id = aa.analise_id), '[]') as motivos
    from public.nota n
    join public.cliente cl on cl.id = n.cliente_id
    left join public.analise_atual aa on aa.nota_id = n.id
    where n.situacao = 'lida'
      and n.escritorio_id in (select privado.escritorios_do_usuario())
      and (p_nota is null or n.id = p_nota)
      and (p_chave is null or n.chave = p_chave)
      and (p_cliente is null or n.cliente_id = p_cliente)
      and (p_competencia is null or n.competencia = date_trunc('month', p_competencia)::date)
      and (p_modelo is null or n.modelo = p_modelo)
      and (p_numero is null or n.numero = p_numero)
      and (p_resultado is null or coalesce(aa.resultado::text, 'sem_analise') = p_resultado)
      and (p_com_pendencia_aberta is null or (coalesce(aa.pendencias_abertas, 0) > 0) = p_com_pendencia_aberta)
  ), filtrada as (
    select * from base where p_motivo is null or motivos ? p_motivo
  ), pagina as (
    select * from filtrada order by emitida_em desc, id
    limit greatest(p_por_pagina, 1) offset (greatest(p_pagina, 1) - 1) * greatest(p_por_pagina, 1)
  )
  select jsonb_build_object(
    'total', (select count(*) from filtrada),
    'itens', coalesce((select jsonb_agg(jsonb_build_object(
      'id', id, 'clienteId', cliente_id, 'clienteNome', cliente_nome, 'modelo', modelo, 'numero', numero,
      'serie', serie, 'chave', chave, 'emitidaEm', emitida_em, 'competencia', competencia,
      'valorTotal', valor_total::text, 'resultado', resultado, 'motivosNaoApurado', motivos,
      'simulado', simulado, 'pendenciasAbertas', abertas, 'piorSeveridade', pior_severidade)
      order by emitida_em desc, id) from pagina), '[]'));
$$;

-- Tudo que a tela da nota precisa, num só retorno. `itens` (memória de cálculo) só sai por aqui.
create function privado.detalhe_da_analise(p_nota uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'nota', jsonb_build_object(
      'id', n.id, 'clienteId', n.cliente_id, 'clienteNome', cl.razao_social, 'modelo', n.modelo, 'numero', n.numero,
      'serie', n.serie, 'chave', n.chave, 'emitidaEm', n.emitida_em, 'competencia', n.competencia,
      'valorTotal', n.valor_total::text, 'situacao', n.situacao,
      'xmlDisponivel', n.caminho_xml is not null and n.xml_apagado_em is null,
      'totais', n.lida->'totais', 'clienteSituacao', cl.situacao,
      'contaSituacao', privado.situacao_da_conta(n.escritorio_id)),
    'atual', (select jsonb_build_object('resultado', aa.resultado, 'simulado', aa.simulado,
        'primeiraConclusiva', aa.primeira_conclusiva, 'pendenciasAbertas', aa.pendencias_abertas,
        'piorSeveridade', aa.pior_severidade) from public.analise_atual aa where aa.nota_id = n.id),
    'analise', (select jsonb_build_object('id', a.id, 'resultado', a.resultado, 'simulado', a.simulado,
        'criadaEm', a.criada_em, 'versaoRegras', a.versao_regras, 'versaoLeitor', a.versao_leitor,
        'versaoMotor', a.versao_motor, 'conferencias', a.conferencias, 'itens', a.itens, 'naoApurado', a.nao_apurado)
      from public.analise_atual aa join public.analise a on a.id = aa.analise_id where aa.nota_id = n.id),
    'pendencias', coalesce((select jsonb_agg(jsonb_build_object(
        'id', p.id, 'causaId', p.causa_id, 'notaId', p.nota_id, 'clienteId', p.cliente_id,
        'codigo', p.codigo, 'severidade', p.severidade, 'item', p.item, 'campo', p.campo, 'situacao', p.situacao,
        'motivoParaIgnorar', p.motivo_ignorar, 'simulado', p.simulado, 'declarado', p.declarado, 'motor', p.motor,
        'unidade', p.unidade, 'impactoCentavos', p.impacto_centavos, 'impacto2027Centavos', p.impacto_2027_centavos,
        'dados', p.dados, 'detectadaEm', p.detectada_em, 'baixadaEm', p.baixada_em, 'baixadaPor', p.baixada_por)
        order by p.item, p.codigo, p.campo) from public.pendencia p where p.nota_id = n.id), '[]'),
    'historico', coalesce((select jsonb_agg(h order by h->>'criadaEm' desc) from (
        select jsonb_build_object('analiseId', a.id, 'criadaEm', a.criada_em, 'resultado', a.resultado,
          'motorApp', a.versao_motor->'regimeRegular'->>'versaoApp') as h
        from public.analise a where a.nota_id = n.id order by a.criada_em desc limit 10) x), '[]'))
  from public.nota n
  join public.cliente cl on cl.id = n.cliente_id
  where n.id = p_nota and n.escritorio_id in (select privado.escritorios_do_usuario());
$$;

/* ---------- Nota faltando ---------- */

create function privado.listar_nota_faltando(
  p_tipo public.tipo_nota_faltando, p_cliente uuid, p_situacao public.situacao_nota_faltando, p_id uuid,
  p_pagina integer, p_por_pagina integer)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with base as (
    select f.*, cl.razao_social as cliente_nome
    from public.nota_faltando f join public.cliente cl on cl.id = f.cliente_id
    where f.escritorio_id in (select privado.escritorios_do_usuario())
      and (p_id is null or f.id = p_id)
      and (p_id is not null or f.situacao = p_situacao)
      and (p_tipo is null or f.tipo = p_tipo)
      and (p_cliente is null or f.cliente_id = p_cliente)
  ), pagina as (
    select * from base order by cliente_nome, numero_de nulls last, competencia, id
    limit greatest(p_por_pagina, 1) offset (greatest(p_pagina, 1) - 1) * greatest(p_por_pagina, 1)
  )
  select jsonb_build_object(
    'total', (select count(*) from base),
    'itens', coalesce((select jsonb_agg(jsonb_build_object(
      'id', id, 'clienteId', cliente_id, 'clienteNome', cliente_nome, 'tipo', tipo, 'modelo', modelo,
      'serie', nullif(serie, ''), 'competencia', competencia, 'numeroDe', numero_de::text, 'numeroAte', numero_ate::text,
      'situacao', situacao, 'motivo', motivo)
      order by cliente_nome, numero_de nulls last, competencia, id) from pagina), '[]'));
$$;

revoke all on function privado.placar_dos_clientes(date, uuid, uuid) from public, anon, authenticated;
revoke all on function privado.listar_causas(uuid, public.situacao_pendencia, public.severidade_pendencia, text, uuid, uuid, date, boolean, text, integer, integer) from public, anon, authenticated;
revoke all on function privado.listar_pendencias_da_causa(uuid, public.situacao_pendencia, integer, integer) from public, anon, authenticated;
revoke all on function privado.listar_notas_analisadas(uuid, date, text, text, public.modelo_nota, text, boolean, text, uuid, integer, integer) from public, anon, authenticated;
revoke all on function privado.detalhe_da_analise(uuid) from public, anon, authenticated;
revoke all on function privado.listar_nota_faltando(public.tipo_nota_faltando, uuid, public.situacao_nota_faltando, uuid, integer, integer) from public, anon, authenticated;

/* ---------- Wrappers públicos ---------- */

create function public.placar_dos_clientes(p_competencia date, p_cliente uuid, p_responsavel uuid)
returns table (
  cliente_id uuid, cliente_nome text, responsavel_id uuid,
  notas_conferidas integer, conformes integer, com_problema integer,
  abertas integer, corrigidas integer, ignoradas integer,
  bloqueia_apontadas integer, bloqueia_abertas integer,
  corrigir_apontadas integer, corrigir_abertas integer,
  revisar_apontadas integer, revisar_abertas integer,
  causas_abertas integer, nao_apuradas integer, simuladas integer, fora_da_reforma integer,
  sem_analise integer, notas_faltando integer,
  valor_em_jogo_centavos bigint, valor_em_jogo_2027_centavos bigint, valor_conferido numeric,
  avaliacao_corrigidas integer, avaliacao_discordancia integer, avaliacao_abertas integer)
language sql stable security definer set search_path = ''
as $$ select * from privado.placar_dos_clientes(p_competencia, p_cliente, p_responsavel); $$;

create function public.listar_causas(
  p_id uuid, p_situacao public.situacao_pendencia, p_severidade public.severidade_pendencia, p_codigo text,
  p_cliente uuid, p_responsavel uuid, p_competencia date, p_simulado boolean, p_ordem text,
  p_pagina integer, p_por_pagina integer)
returns jsonb language sql stable security definer set search_path = ''
as $$ select privado.listar_causas(p_id, p_situacao, p_severidade, p_codigo, p_cliente, p_responsavel,
  p_competencia, p_simulado, p_ordem, p_pagina, p_por_pagina); $$;

create function public.listar_pendencias_da_causa(p_causa uuid, p_situacao public.situacao_pendencia, p_pagina integer, p_por_pagina integer)
returns jsonb language sql stable security definer set search_path = ''
as $$ select privado.listar_pendencias_da_causa(p_causa, p_situacao, p_pagina, p_por_pagina); $$;

create function public.listar_notas_analisadas(
  p_cliente uuid, p_competencia date, p_resultado text, p_motivo text, p_modelo public.modelo_nota,
  p_numero text, p_com_pendencia_aberta boolean, p_chave text, p_nota uuid, p_pagina integer, p_por_pagina integer)
returns jsonb language sql stable security definer set search_path = ''
as $$ select privado.listar_notas_analisadas(p_cliente, p_competencia, p_resultado, p_motivo, p_modelo, p_numero,
  p_com_pendencia_aberta, p_chave, p_nota, p_pagina, p_por_pagina); $$;

create function public.detalhe_da_analise(p_nota uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$ select privado.detalhe_da_analise(p_nota); $$;

create function public.listar_nota_faltando(
  p_tipo public.tipo_nota_faltando, p_cliente uuid, p_situacao public.situacao_nota_faltando, p_id uuid,
  p_pagina integer, p_por_pagina integer)
returns jsonb language sql stable security definer set search_path = ''
as $$ select privado.listar_nota_faltando(p_tipo, p_cliente, p_situacao, p_id, p_pagina, p_por_pagina); $$;

comment on function public.placar_dos_clientes(date, uuid, uuid) is 'rpc: uma linha de placar por cliente e competência (004)';
comment on function public.listar_causas(uuid, public.situacao_pendencia, public.severidade_pendencia, text, uuid, uuid, date, boolean, text, integer, integer) is 'rpc: causas com contagens e valor em jogo, paginadas (004)';
comment on function public.listar_pendencias_da_causa(uuid, public.situacao_pendencia, integer, integer) is 'rpc: pendências de uma causa, paginadas (004)';
comment on function public.listar_notas_analisadas(uuid, date, text, text, public.modelo_nota, text, boolean, text, uuid, integer, integer) is 'rpc: notas com o resultado da análise atual, paginadas (004)';
comment on function public.detalhe_da_analise(uuid) is 'rpc: análise atual, itens, pendências e as últimas dez análises de uma nota (004)';
comment on function public.listar_nota_faltando(public.tipo_nota_faltando, uuid, public.situacao_nota_faltando, uuid, integer, integer) is 'rpc: avisos de nota faltando, paginados (004)';

revoke all on function public.placar_dos_clientes(date, uuid, uuid),
  public.listar_causas(uuid, public.situacao_pendencia, public.severidade_pendencia, text, uuid, uuid, date, boolean, text, integer, integer),
  public.listar_pendencias_da_causa(uuid, public.situacao_pendencia, integer, integer),
  public.listar_notas_analisadas(uuid, date, text, text, public.modelo_nota, text, boolean, text, uuid, integer, integer),
  public.detalhe_da_analise(uuid),
  public.listar_nota_faltando(public.tipo_nota_faltando, uuid, public.situacao_nota_faltando, uuid, integer, integer)
  from public, anon;
grant execute on function public.placar_dos_clientes(date, uuid, uuid),
  public.listar_causas(uuid, public.situacao_pendencia, public.severidade_pendencia, text, uuid, uuid, date, boolean, text, integer, integer),
  public.listar_pendencias_da_causa(uuid, public.situacao_pendencia, integer, integer),
  public.listar_notas_analisadas(uuid, date, text, text, public.modelo_nota, text, boolean, text, uuid, integer, integer),
  public.detalhe_da_analise(uuid),
  public.listar_nota_faltando(public.tipo_nota_faltando, uuid, public.situacao_nota_faltando, uuid, integer, integer)
  to authenticated;
