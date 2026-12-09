-- Correções da revisão de segurança da onda 3. Tudo entra por `create or replace`, sem mexer nas migrações antigas.

/* ---------- 1. Relatório: o banco sobrescreve o que ele sabe ---------- */

-- Antes, o retrato do chamador valia como veio: um analista podia apontar `logoCaminho` para a pasta de
-- outro escritório, ou forjar o nome e o CNPJ do cliente. Agora logo, nome do escritório, CNPJ e nome do
-- cliente saem das tabelas. O chamador só pode esconder (logo nulo, nome nulo), nunca trocar.
create or replace function public.criar_rascunho_do_relatorio(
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
  esc public.escritorio;
  dados jsonb := p_dados;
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

  select * into esc from public.escritorio e where e.id = cli.escritorio_id;
  if jsonb_typeof(dados -> 'escritorio') = 'object' then
    dados := jsonb_set(dados, '{escritorio,nome}', to_jsonb(coalesce(esc.nome_fantasia, esc.nome)));
    if jsonb_typeof(dados #> '{escritorio,logoCaminho}') = 'string' then
      dados := jsonb_set(dados, '{escritorio,logoCaminho}', coalesce(to_jsonb(esc.logo_caminho), 'null'::jsonb));
    elsif dados #> '{escritorio,logoCaminho}' is distinct from 'null'::jsonb then
      dados := jsonb_set(dados, '{escritorio,logoCaminho}', 'null'::jsonb);
    end if;
  end if;
  if jsonb_typeof(dados -> 'cliente') = 'object' then
    dados := jsonb_set(dados, '{cliente,cnpj}', to_jsonb(cli.cnpj));
    if jsonb_typeof(dados #> '{cliente,nome}') = 'string' then
      dados := jsonb_set(dados, '{cliente,nome}', to_jsonb(btrim(cli.razao_social)));
    elsif dados #> '{cliente,nome}' is distinct from 'null'::jsonb then
      dados := jsonb_set(dados, '{cliente,nome}', 'null'::jsonb);
    end if;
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
  values (cli.escritorio_id, p_cliente, p_competencia, p_linguagem, p_secoes, dados, nullif(p_recado, ''),
    p_recado_origem, p_versao_regras, coalesce((dados ->> 'versaoDoModelo')::int, 1), (select auth.uid()))
  returning public.relatorio.id into novo;

  insert into public.evento_auditoria (escritorio_id, usuario_id, acao, alvo_tipo, alvo_id, detalhes)
  values (cli.escritorio_id, (select auth.uid()), 'relatorio.criado', 'relatorio', novo,
    jsonb_build_object('competencia', p_competencia, 'linguagem', p_linguagem));
  return query select novo, true;
end;
$$;

/* ---------- 2. Aviso: situação da conta e texto conferidos no banco ---------- */

-- Espelha só os padrões de dígitos de `conferirTextoDoAviso`: chave de acesso (44 ou 50 dígitos),
-- CNPJ (14, ou o alfanumérico), CPF (11 com máscara ou de dígito verificador válido) e sequência longa
-- (15 ou mais). Corrida de dígitos aceita um separador (espaço, ponto, hífen, barra) entre dígitos.
create function privado.cpf_valido(digitos text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  soma integer;
  tamanho integer;
  k integer;
begin
  if length(digitos) <> 11 or digitos ~ '^(\d)\1{10}$' then
    return false;
  end if;
  foreach tamanho in array array[9, 10] loop
    soma := 0;
    for k in 0 .. tamanho - 1 loop
      soma := soma + substr(digitos, k + 1, 1)::int * (tamanho + 1 - k);
    end loop;
    if ((soma * 10) % 11) % 10 <> substr(digitos, tamanho + 1, 1)::int then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

create function privado.texto_do_aviso_ok(texto text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  corrida text;
  digitos text;
begin
  if btrim(texto) = '' or length(texto) > 3000 then
    return false;
  end if;
  for corrida in select m[1] from regexp_matches(texto, '(\d(?:[ .\-/]?\d)*)', 'g') as m loop
    digitos := regexp_replace(corrida, '\D', '', 'g');
    if length(digitos) in (44, 50) or length(digitos) = 14 or length(digitos) >= 15 then
      return false;
    end if;
    if length(digitos) = 11 and (corrida ~ '^\d{3}\.\d{3}\.\d{3}-\d{2}$' or privado.cpf_valido(digitos)) then
      return false;
    end if;
  end loop;
  if texto ~ '\m(?=[0-9A-Z]{0,11}\d)(?=[0-9A-Z]{0,11}[A-Z])[0-9A-Z]{12}\d{2}\M' then
    return false;
  end if;
  return true;
end;
$$;
revoke all on function privado.cpf_valido(text), privado.texto_do_aviso_ok(text) from public, anon, authenticated;

create or replace function privado.criar_aviso(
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
  -- Mesmo teste da 004 e da 007: conta suspensa ou cancelada não dispara aviso a terceiros.
  if not privado.conta_escreve(cli.escritorio_id) then
    raise exception 'conta_suspensa' using errcode = 'P0001';
  end if;

  -- Replay da mesma requisição devolve o mesmo aviso, mesmo que o contato tenha mudado no meio.
  select a.id into novo from public.aviso a
    where a.escritorio_id = cli.escritorio_id and a.id_requisicao = p_id_requisicao;
  if found then
    return novo;
  end if;

  -- O Next já confere o texto, mas quem chama a função direto também passa por aqui.
  if not privado.texto_do_aviso_ok(p_texto) then
    raise exception 'texto_invalido' using errcode = 'P0001';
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

/* ---------- 3. PDF órfão no Storage ---------- */

-- `relatorio` some por cascata (cliente apagado, escritório cancelado) e leva junto o único registro do
-- caminho do PDF. Esta lista é a rede: objeto do bucket sem nenhuma linha que o aponte e com mais de um
-- dia (a folga cobre o PDF gravado que o worker ainda não registrou). O worker apaga pela API do Storage.
-- Serve também ao `apagar_relatorio`: se a remoção do arquivo falhar depois de o caminho ser zerado,
-- o objeto cai aqui no dia seguinte.
create function public.relatorios_orfaos(p_limite integer default 500)
returns table (caminho text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.name
  from storage.objects o
  where o.bucket_id = 'relatorios'
    and o.created_at < now() - interval '1 day'
    and not exists (select 1 from public.relatorio r where r.arquivo_caminho = o.name)
  order by o.created_at
  limit least(greatest(p_limite, 1), 5000);
$$;
revoke all on function public.relatorios_orfaos(integer) from public, anon, authenticated;
grant execute on function public.relatorios_orfaos(integer) to service_role;
