-- Spec 004 · Funções do worker: contexto, gravar a análise e achar nota sem análise.
-- Só o service_role executa. A lógica fica em `privado`; o wrapper `public` é o que o PostgREST enxerga.

create function privado.uf_do_codigo(p_codigo text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case substr(p_codigo, 1, 2)
    when '11' then 'RO' when '12' then 'AC' when '13' then 'AM' when '14' then 'RR' when '15' then 'PA'
    when '16' then 'AP' when '17' then 'TO' when '21' then 'MA' when '22' then 'PI' when '23' then 'CE'
    when '24' then 'RN' when '25' then 'PB' when '26' then 'PE' when '27' then 'AL' when '28' then 'SE'
    when '29' then 'BA' when '31' then 'MG' when '32' then 'ES' when '33' then 'RJ' when '35' then 'SP'
    when '41' then 'PR' when '42' then 'SC' when '43' then 'RS' when '50' then 'MS' when '51' then 'MT'
    when '52' then 'GO' when '53' then 'DF' end;
$$;

-- Linha vigente da tabela de referência: município, depois UF, depois nacional.
create function privado.referencia_vigente(p_data date, p_uf text, p_municipio text)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'vigenciaInicio', r.vigencia_inicio,
    'vigenciaFim', r.vigencia_fim,
    'uf', r.uf,
    'municipioIbge', r.municipio_ibge,
    'cbs', r.cbs::text,
    'ibsEstadual', r.ibs_estadual::text,
    'ibsMunicipal', r.ibs_municipal::text)
  from public.aliquota_referencia r
  where r.vigencia_inicio <= p_data
    and (r.vigencia_fim is null or r.vigencia_fim >= p_data)
    and (r.municipio_ibge is null or r.municipio_ibge = p_municipio)
    and (r.uf is null or r.uf = p_uf)
  order by (r.municipio_ibge is not null) desc, (r.uf is not null) desc, r.vigencia_inicio desc
  limit 1;
$$;

create function privado.contexto_da_analise(p_nota uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'nota', jsonb_build_object(
      'id', n.id, 'escritorioId', n.escritorio_id, 'clienteId', n.cliente_id, 'situacao', n.situacao,
      'modelo', n.modelo, 'competencia', n.competencia, 'emitidaEm', n.emitida_em,
      'caminhoXml', n.caminho_xml, 'xmlApagadoEm', n.xml_apagado_em,
      'versaoLeitor', n.versao_leitor, 'lida', n.lida),
    'clienteSituacao', c.situacao,
    'contaSituacao', privado.situacao_da_conta(n.escritorio_id),
    'cAtivSN', s.c_ativ_sn,
    'aliquotasSimples', (
      select jsonb_build_object('pIBS', a.p_ibs::text, 'pCBS', a.p_cbs::text)
      from public.aliquota_simples_cliente a
      where a.cliente_id = n.cliente_id and a.competencia = n.competencia),
    'referencia', privado.referencia_vigente(
      (n.emitida_em at time zone 'America/Sao_Paulo')::date,
      privado.uf_do_codigo(coalesce(n.lida->>'municipioFatoGerador', n.lida->'nfse'->>'cLocalidadeIncid', n.lida->'nfse'->>'cLocIncid')),
      coalesce(n.lida->>'municipioFatoGerador', n.lida->'nfse'->>'cLocalidadeIncid', n.lida->'nfse'->>'cLocIncid')),
    'referencia2027', privado.referencia_vigente(
      date '2027-01-01',
      privado.uf_do_codigo(coalesce(n.lida->>'municipioFatoGerador', n.lida->'nfse'->>'cLocalidadeIncid', n.lida->'nfse'->>'cLocIncid')),
      coalesce(n.lida->>'municipioFatoGerador', n.lida->'nfse'->>'cLocalidadeIncid', n.lida->'nfse'->>'cLocIncid')),
    'leiauteAnterior', (
      select a.conferencias->>'leiaute' from public.analise a
      where a.nota_id = n.id order by a.criada_em desc limit 1))
  from public.nota n
  join public.cliente c on c.id = n.cliente_id and c.escritorio_id = n.escritorio_id
  left join public.config_simples_cliente s on s.cliente_id = n.cliente_id
  where n.id = p_nota;
$$;

/* ---------- Gravar a análise ---------- */

create function privado.gravar_analise(p_escritorio uuid, p_nota uuid, p_analise jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  campos_permitidos constant text[] := array['codigoDoMotor', 'mensagemDoLeiaute', 'ncm', 'nbs', 'cst',
    'cClassTrib', 'cIndOp', 'admitidas', 'aliquotaDeclarada', 'aliquotaMotor', 'aliquotaUfDeclarada',
    'aliquotaMunDeclarada', 'aliquotaUfMotor', 'aliquotaMunMotor', 'municipioDeclarado', 'municipioEsperado',
    'localDoMotor', 'campoDoTotal', 'descontoDoItem', 'componentes', 'itensAfetados'];
  n public.nota%rowtype;
  id_analise uuid;
  resultado public.resultado_analise := (p_analise->>'resultado')::public.resultado_analise;
  simulada boolean := coalesce((p_analise->>'simulado')::boolean, false);
  pendencias jsonb := coalesce(p_analise->'pendencias', '[]');
  pend jsonb;
  c public.causa%rowtype;
  antiga public.pendencia%rowtype;
  causas uuid[] := '{}';
  estado public.situacao_pendencia;
  motivo public.motivo_ignorar;
  baixada timestamptz;
  conferidos text[];
begin
  select * into n from public.nota where id = p_nota and escritorio_id = p_escritorio for update;
  if not found then
    return null;
  end if;

  for pend in select e from jsonb_array_elements(pendencias) e loop
    if jsonb_typeof(coalesce(pend->'dados', '{}')) <> 'object'
       or exists (select 1 from jsonb_object_keys(coalesce(pend->'dados', '{}')) k where k <> all (campos_permitidos)) then
      raise exception 'dados_fora_da_lista' using errcode = '22023';
    end if;
  end loop;

  insert into public.analise (escritorio_id, cliente_id, nota_id, resultado, simulado, versao_regras, versao_motor,
    versao_motor_chave, versao_leitor, entrada_hash, conferencias, itens, nao_apurado, duracao_ms)
  values (p_escritorio, n.cliente_id, p_nota, resultado, simulada, p_analise->>'versaoRegras',
    p_analise->'versaoMotor', p_analise->>'versaoMotorChave', p_analise->>'versaoLeitor',
    p_analise->>'entradaHash', p_analise->'conferencias', coalesce(p_analise->'itens', '[]'),
    coalesce(p_analise->'naoApurado', '[]'), nullif(p_analise->>'duracaoMs', '')::integer)
  on conflict (nota_id, versao_regras, versao_motor_chave, entrada_hash) do nothing
  returning id into id_analise;

  if id_analise is null then
    select a.id into id_analise from public.analise a
    where a.nota_id = p_nota and a.versao_regras = p_analise->>'versaoRegras'
      and a.versao_motor_chave = p_analise->>'versaoMotorChave' and a.entrada_hash = p_analise->>'entradaHash';
    return jsonb_build_object('analise_id', id_analise, 'criada', false);
  end if;

  insert into public.analise_atual (nota_id, escritorio_id, cliente_id, competencia, analise_id, resultado,
    primeira_conclusiva, simulado)
  values (p_nota, p_escritorio, n.cliente_id, n.competencia, id_analise, resultado,
    case when resultado in ('conforme', 'com_pendencia') then resultado end, simulada)
  on conflict (nota_id) do update set
    analise_id = excluded.analise_id,
    resultado = excluded.resultado,
    simulado = excluded.simulado,
    competencia = excluded.competencia,
    primeira_conclusiva = coalesce(public.analise_atual.primeira_conclusiva, excluded.primeira_conclusiva),
    atualizada_em = now();

  for pend in select e from jsonb_array_elements(pendencias) e loop
    insert into public.causa (escritorio_id, cliente_id, codigo, chave, simulado, severidade)
    values (p_escritorio, n.cliente_id, pend->>'codigo', pend->>'chaveDaCausa', simulada,
      (pend->>'severidade')::public.severidade_pendencia)
    on conflict (escritorio_id, cliente_id, codigo, chave, simulado) do update set atualizada_em = now()
    returning * into c;

    select * into antiga from public.pendencia p
    where p.nota_id = p_nota and p.codigo = pend->>'codigo'
      and p.item = (pend->>'item')::integer and p.campo = coalesce(pend->>'campo', '');

    if not found then
      estado := 'aberta';
      motivo := null;
      baixada := null;
      if c.situacao in ('corrigida', 'ignorada') and c.baixada_em is not null then
        if n.emitida_em <= c.baixada_em then
          estado := c.situacao;
          motivo := c.motivo_ignorar;
          baixada := c.baixada_em;
        else
          update public.causa set situacao = 'aberta', motivo_ignorar = null, baixada_em = null, baixada_por = null
          where id = c.id;
        end if;
      end if;
      insert into public.pendencia (escritorio_id, cliente_id, nota_id, causa_id, analise_id, primeira_analise_id,
        codigo, severidade, item, campo, situacao, motivo_ignorar, simulado, declarado, motor, unidade,
        impacto_centavos, impacto_2027_centavos, dados, baixada_em)
      values (p_escritorio, n.cliente_id, p_nota, c.id, id_analise, id_analise, pend->>'codigo',
        (pend->>'severidade')::public.severidade_pendencia, (pend->>'item')::integer, coalesce(pend->>'campo', ''),
        estado, motivo, simulada, pend->>'declarado', pend->>'motor', pend->>'unidade',
        nullif(pend->>'impactoCentavos', '')::bigint, nullif(pend->>'impacto2027Centavos', '')::bigint,
        coalesce(pend->'dados', '{}'), baixada);
    else
      update public.pendencia set
        causa_id = c.id, analise_id = id_analise,
        severidade = (pend->>'severidade')::public.severidade_pendencia,
        simulado = simulada, declarado = pend->>'declarado', motor = pend->>'motor', unidade = pend->>'unidade',
        impacto_centavos = nullif(pend->>'impactoCentavos', '')::bigint,
        impacto_2027_centavos = nullif(pend->>'impacto2027Centavos', '')::bigint,
        dados = coalesce(pend->'dados', '{}'),
        situacao = case when situacao = 'obsoleta' then 'aberta'::public.situacao_pendencia else situacao end,
        atualizada_em = now()
      where id = antiga.id;
      if antiga.causa_id <> c.id then
        causas := causas || antiga.causa_id;
      end if;
    end if;
    causas := causas || c.id;
  end loop;

  -- Só marca `obsoleta` o código que esta análise realmente conferiu.
  select coalesce(array_agg(x), '{}') into conferidos from jsonb_array_elements_text(coalesce(p_analise->'conferidos', '[]')) x;
  for antiga in
    select p.* from public.pendencia p
    where p.nota_id = p_nota and p.situacao = 'aberta' and p.codigo = any (conferidos)
      and not exists (
        select 1 from jsonb_array_elements(pendencias) e
        where e->>'codigo' = p.codigo and (e->>'item')::integer = p.item and coalesce(e->>'campo', '') = p.campo)
  loop
    update public.pendencia set situacao = 'obsoleta', atualizada_em = now() where id = antiga.id;
    causas := causas || antiga.causa_id;
  end loop;

  perform privado.recalcular_causa(x) from (select distinct unnest(causas) as x) t;
  perform privado.recalcular_nota(p_nota);

  if n.modelo in ('nfe', 'nfce') then
    insert into privado.numeracao_pendente (cliente_id, modelo, serie)
    values (n.cliente_id, n.modelo, coalesce(n.serie, ''))
    on conflict do nothing;
  end if;

  return jsonb_build_object('analise_id', id_analise, 'criada', true);
end;
$$;

-- A varredura: nota lida sem análise, de cliente ativo e conta que escreve.
create function privado.notas_sem_analise(p_limite integer)
returns table (nota_id uuid, escritorio_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select n.id, n.escritorio_id
  from public.nota n
  join public.cliente c on c.id = n.cliente_id
  where n.situacao = 'lida'
    and n.criado_em < now() - interval '2 minutes'
    and c.situacao = 'ativo'
    and privado.situacao_da_conta(n.escritorio_id) in ('teste', 'ativa', 'atrasada')
    and not exists (select 1 from public.analise_atual a where a.nota_id = n.id)
  order by n.criado_em
  limit least(greatest(p_limite, 1), 2000);
$$;

revoke all on function privado.uf_do_codigo(text) from public, anon, authenticated;
revoke all on function privado.referencia_vigente(date, text, text) from public, anon, authenticated;
revoke all on function privado.contexto_da_analise(uuid) from public, anon, authenticated;
revoke all on function privado.gravar_analise(uuid, uuid, jsonb) from public, anon, authenticated;
revoke all on function privado.notas_sem_analise(integer) from public, anon, authenticated;

create function public.contexto_da_analise(p_nota uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$ select privado.contexto_da_analise(p_nota); $$;

create function public.gravar_analise(p_escritorio uuid, p_nota uuid, p_analise jsonb)
returns jsonb
language sql
security definer
set search_path = ''
as $$ select privado.gravar_analise(p_escritorio, p_nota, p_analise); $$;

create function public.notas_sem_analise(p_limite integer)
returns table (nota_id uuid, escritorio_id uuid)
language sql
stable
security definer
set search_path = ''
as $$ select * from privado.notas_sem_analise(p_limite); $$;

revoke all on function public.contexto_da_analise(uuid) from public, anon, authenticated;
revoke all on function public.gravar_analise(uuid, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.notas_sem_analise(integer) from public, anon, authenticated;
grant execute on function public.contexto_da_analise(uuid) to service_role;
grant execute on function public.gravar_analise(uuid, uuid, jsonb) to service_role;
grant execute on function public.notas_sem_analise(integer) to service_role;
grant execute on function privado.contexto_da_analise(uuid), privado.gravar_analise(uuid, uuid, jsonb),
  privado.notas_sem_analise(integer) to service_role;
