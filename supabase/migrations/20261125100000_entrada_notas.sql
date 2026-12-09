-- Spec 003 · Entrada de notas: forma extra, GRANT por coluna, políticas de escrita e funções.
-- As cinco tabelas já existem em 20261125000100. Quem grava lote de e-mail e de link, nota e
-- quarentena é o servidor (service_role), sempre por função; a pessoa só escreve o que está abaixo.

/* ---------- Forma ---------- */

-- Liberar da quarentena cria um lote de um arquivo; o worker sabe que ali a assinatura e a carteira
-- já foram aceitas por uma pessoa e não manda o arquivo de volta para a quarentena.
alter table public.lote
  add column liberacao_de uuid references public.quarentena (id) on delete set null;

-- O link e a nota só apontam para cliente do próprio escritório.
alter table public.link_envio
  add constraint link_envio_cliente_do_escritorio
  foreign key (escritorio_id, cliente_id) references public.cliente (escritorio_id, id) on delete cascade;
alter table public.nota
  add constraint nota_cliente_do_escritorio
  foreign key (escritorio_id, cliente_id) references public.cliente (escritorio_id, id) on delete cascade;

create trigger config_entrada_atualizada before update on public.config_entrada
  for each row execute function privado.carimbar_atualizacao();

-- Cancelamento que chegou antes da nota: a nota nasce cancelada. Só as funções abaixo mexem aqui.
create table privado.cancelamento_pendente (
  escritorio_id uuid not null references public.escritorio (id) on delete cascade,
  chave text not null check (chave ~ '^[0-9]{44}$'),
  recebido_em timestamptz not null default now(),
  primary key (escritorio_id, chave)
);

-- Idempotência do e-mail: um Message-ID por escritório (o mesmo e-mail pode ir a dois endereços).
-- Guarda só o hash do Message-ID e o remetente mascarado.
create table privado.email_recebido (
  escritorio_id uuid not null references public.escritorio (id) on delete cascade,
  id_mensagem_hash text not null check (id_mensagem_hash ~ '^[0-9a-f]{64}$'),
  remetente_mascarado text,
  recebido_em timestamptz not null default now(),
  primary key (escritorio_id, id_mensagem_hash)
);

revoke all on privado.cancelamento_pendente, privado.email_recebido from public, anon, authenticated;

/* ---------- Apelido do e-mail de entrada ---------- */

-- `<nome limpo>-<4 caracteres aleatórios>`; o sufixo impede adivinhar o endereço de outro escritório.
create function privado.apelido_novo(base text)
returns text
language plpgsql
set search_path = ''
as $$
declare
  limpo text;
  candidato text;
begin
  limpo := lower(translate(
    coalesce(base, ''),
    'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ',
    'aaaaaeeeeiiiiooooouuuucnaaaaaeeeeiiiiooooouuuucn'
  ));
  limpo := btrim(left(btrim(regexp_replace(limpo, '[^a-z0-9]+', '-', 'g'), '-'), 40), '-');
  if length(limpo) < 3 then
    limpo := 'escritorio';
  end if;
  loop
    candidato := limpo || '-' || substr(md5(gen_random_uuid()::text), 1, 4);
    exit when not exists (select 1 from public.config_entrada c where c.apelido = candidato);
  end loop;
  return candidato;
end;
$$;

revoke all on function privado.apelido_novo(text) from public, anon, authenticated;

create function privado.criar_config_entrada()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.config_entrada (escritorio_id, apelido)
  values (new.id, privado.apelido_novo(new.nome));
  return new;
end;
$$;

revoke all on function privado.criar_config_entrada() from public, anon, authenticated;

create trigger escritorio_config_entrada after insert on public.escritorio
  for each row execute function privado.criar_config_entrada();

-- Escritórios que já existiam ganham a configuração.
insert into public.config_entrada (escritorio_id, apelido)
select e.id, privado.apelido_novo(e.nome)
from public.escritorio e
where not exists (select 1 from public.config_entrada c where c.escritorio_id = e.id);

/* ---------- GRANT e políticas ---------- */

-- config_entrada: todo membro lê; só o dono liga, desliga e muda retenção e pedido. O apelido só muda por função.
grant select on public.config_entrada to authenticated;
grant update (email_ligado, retencao_dias, dia_pedido, pedido_ligado) on public.config_entrada to authenticated;

create policy config_entrada_update on public.config_entrada for update to authenticated
  using (privado.tem_papel(escritorio_id, array['dono']::public.papel[]))
  with check (privado.tem_papel(escritorio_id, array['dono']::public.papel[]));

-- link_envio: dono e analista criam e revogam; o hash do token nunca volta para a tela.
grant select (id, escritorio_id, cliente_id, expira_em, revogado_em, criado_por, criado_em)
  on public.link_envio to authenticated;
grant insert (escritorio_id, cliente_id, token_hash, expira_em, criado_por) on public.link_envio to authenticated;
grant update (revogado_em) on public.link_envio to authenticated;

create policy link_envio_insert on public.link_envio for insert to authenticated
  with check (
    privado.tem_papel(escritorio_id, array['dono', 'analista']::public.papel[])
    and criado_por = (select auth.uid())
    and expira_em > now()
    and expira_em <= now() + interval '31 days'
  );
create policy link_envio_update on public.link_envio for update to authenticated
  using (
    privado.tem_papel(escritorio_id, array['dono', 'analista']::public.papel[])
    and revogado_em is null
  )
  with check (
    privado.tem_papel(escritorio_id, array['dono', 'analista']::public.papel[])
    and revogado_em is not null
  );

-- lote: todo membro lê; dono e analista abrem um lote de upload. O resto vem do servidor.
grant select on public.lote to authenticated;
grant insert (escritorio_id, origem, criado_por) on public.lote to authenticated;

create policy lote_insert on public.lote for insert to authenticated
  with check (
    privado.tem_papel(escritorio_id, array['dono', 'analista']::public.papel[])
    and origem = 'upload'
    and criado_por = (select auth.uid())
  );

-- nota: todo membro lê, menos o caminho do XML, que só sai por baixar_xml_da_nota. Ninguém escreve.
grant select (id, escritorio_id, cliente_id, lote_id, chave, modelo, numero, serie, emitida_em, competencia,
  situacao, assinatura, valor_total, xml_apagado_em, lida, versao_leitor, criado_em)
  on public.nota to authenticated;

-- quarentena: dono e analista leem e descartam. Liberar só pela função, que cria o lote.
grant select on public.quarentena to authenticated;
grant update (resolvido_em, resolvido_por, resolucao) on public.quarentena to authenticated;

create policy quarentena_descartar on public.quarentena for update to authenticated
  using (
    privado.tem_papel(escritorio_id, array['dono', 'analista']::public.papel[])
    and resolvido_em is null
  )
  with check (
    privado.tem_papel(escritorio_id, array['dono', 'analista']::public.papel[])
    and resolucao = 'descartada'
    and resolvido_em is not null
    and resolvido_por = (select auth.uid())
  );

/* ---------- Funções da pessoa (rpc) ---------- */

-- Troca o apelido (e, com ele, o endereço). O antigo para de aceitar na hora porque deixa de existir.
create function public.trocar_apelido_entrada(p_escritorio uuid, p_base text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  novo text;
begin
  if not privado.tem_papel(p_escritorio, array['dono']::public.papel[]) then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if p_base is not null and p_base !~ '^[a-z0-9][a-z0-9-]{2,40}$' then
    raise exception 'apelido_invalido' using errcode = '22023';
  end if;

  novo := privado.apelido_novo(coalesce(p_base, (select e.nome from public.escritorio e where e.id = p_escritorio)));
  update public.config_entrada set apelido = novo where escritorio_id = p_escritorio;
  if not found then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  return novo;
end;
$$;

-- Devolve o caminho do XML guardado e deixa o registro na trilha. Nulo quando a nota não é visível
-- para quem chama; o servidor assina o caminho por 60 s depois disto.
create function public.baixar_xml_da_nota(p_nota uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  alvo public.nota;
begin
  select * into alvo from public.nota n where n.id = p_nota;
  if not found or not privado.tem_papel(alvo.escritorio_id, array['dono', 'analista']::public.papel[]) then
    return null;
  end if;
  if alvo.caminho_xml is null or alvo.xml_apagado_em is not null then
    raise exception 'xml_apagado' using errcode = 'P0001';
  end if;

  insert into public.evento_auditoria (escritorio_id, usuario_id, acao, alvo_tipo, alvo_id)
  values (alvo.escritorio_id, (select auth.uid()), 'nota.xml_baixado', 'nota', alvo.id);

  return alvo.caminho_xml;
end;
$$;

-- Libera um arquivo da quarentena: marca como liberado e cria um lote de um arquivo (já copiado no
-- Storage pelo servidor para <escritorio>/<p_novo_lote>/), que vai para a fila. Nulo = não visível.
create function public.liberar_quarentena(p_item uuid, p_novo_lote uuid, p_id_requisicao text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  alvo public.quarentena;
begin
  select * into alvo from public.quarentena q where q.id = p_item for update;
  if not found or not privado.tem_papel(alvo.escritorio_id, array['dono', 'analista']::public.papel[]) then
    return null;
  end if;
  if alvo.resolvido_em is not null then
    raise exception 'ja_resolvida' using errcode = 'P0001';
  end if;
  if alvo.motivo not in ('assinatura_invalida', 'assinatura_ausente', 'cnpj_fora_da_carteira', 'cnpj_de_outro_cliente') then
    raise exception 'motivo_nao_liberavel' using errcode = 'P0001';
  end if;

  insert into public.lote (id, escritorio_id, origem, situacao, criado_por, liberacao_de)
  values (p_novo_lote, alvo.escritorio_id, alvo.origem, 'na_fila', (select auth.uid()), alvo.id);

  update public.quarentena
  set resolvido_em = now(), resolvido_por = (select auth.uid()), resolucao = 'liberada'
  where id = alvo.id;

  perform public.fila_enviar('lotes', jsonb_build_object('loteId', p_novo_lote, 'idRequisicao', p_id_requisicao));
  return p_novo_lote;
end;
$$;

/* ---------- Funções do servidor (service_role) ---------- */

-- Upload da equipe: o arquivo já está no Storage; o lote sai de aguardando_envio e entra na fila.
create function public.lote_enviado(p_lote uuid, p_escritorio uuid, p_id_requisicao text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.lote set situacao = 'na_fila'
  where id = p_lote and escritorio_id = p_escritorio and origem = 'upload' and situacao = 'aguardando_envio';
  if not found then
    return false;
  end if;
  perform public.fila_enviar('lotes', jsonb_build_object('loteId', p_lote, 'idRequisicao', p_id_requisicao));
  return true;
end;
$$;

-- E-mail e link: o lote já nasce na fila. Com o hash do Message-ID, a repetição devolve false e não cria nada.
create function public.receber_lote(
  p_lote uuid,
  p_escritorio uuid,
  p_origem public.origem_lote,
  p_link uuid,
  p_id_requisicao text,
  p_id_mensagem_hash text default null,
  p_remetente_mascarado text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_origem = 'upload' then
    raise exception 'origem_invalida' using errcode = '22023';
  end if;
  if p_link is not null and not exists (
    select 1 from public.link_envio l where l.id = p_link and l.escritorio_id = p_escritorio
  ) then
    raise exception 'link_invalido' using errcode = '22023';
  end if;

  if p_id_mensagem_hash is not null then
    insert into privado.email_recebido (escritorio_id, id_mensagem_hash, remetente_mascarado)
    values (p_escritorio, p_id_mensagem_hash, p_remetente_mascarado)
    on conflict do nothing;
    if not found then
      return false;
    end if;
  end if;

  insert into public.lote (id, escritorio_id, origem, situacao, link_envio_id)
  values (p_lote, p_escritorio, p_origem, 'na_fila', p_link);

  perform public.fila_enviar('lotes', jsonb_build_object('loteId', p_lote, 'idRequisicao', p_id_requisicao));
  return true;
end;
$$;

create function public.email_ja_recebido(p_escritorio uuid, p_id_mensagem_hash text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from privado.email_recebido r
    where r.escritorio_id = p_escritorio and r.id_mensagem_hash = p_id_mensagem_hash
  );
$$;

-- Cadastro automático do cliente que aparece no XML (origem 'xml'). Já existindo, não mexe e diz criado = false.
-- SPEC 008: a checagem do limite de CNPJs do plano entra aqui, antes do insert; no limite, a função
-- devolve cliente_id nulo e o worker manda a nota para a quarentena (cnpj_fora_da_carteira).
create function public.cadastrar_cliente_do_xml(
  p_escritorio uuid,
  p_cnpj text,
  p_razao_social text,
  p_nome_fantasia text default null,
  p_regime public.regime_cliente default null,
  p_uf text default null,
  p_municipio_ibge text default null,
  p_situacao_cadastral text default null
)
returns table (cliente_id uuid, criado boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  novo uuid;
begin
  insert into public.cliente (escritorio_id, cnpj, razao_social, nome_fantasia, regime, uf, municipio_ibge,
    situacao_cadastral, origem)
  values (p_escritorio, p_cnpj, left(btrim(p_razao_social), 200), left(p_nome_fantasia, 200), p_regime, p_uf,
    p_municipio_ibge, left(p_situacao_cadastral, 100), 'xml')
  on conflict (escritorio_id, cnpj) do nothing
  returning id into novo;

  if novo is not null then
    return query select novo, true;
  else
    return query select c.id, false from public.cliente c where c.escritorio_id = p_escritorio and c.cnpj = p_cnpj;
  end if;
end;
$$;

-- Grava a nota lida. A chave é única por escritório: a segunda cópia devolve criada = false e não gera análise.
-- Nota 'lida' vira a mensagem analisar_nota na fila analises; as outras situações não são analisadas.
-- Cancelamento que chegou antes faz a nota nascer cancelada.
create function public.gravar_nota(
  p_escritorio uuid,
  p_cliente uuid,
  p_lote uuid,
  p_chave text,
  p_modelo public.modelo_nota,
  p_numero text,
  p_serie text,
  p_emitida_em timestamptz,
  p_competencia date,
  p_situacao public.situacao_nota,
  p_assinatura public.assinatura_nota,
  p_valor_total numeric,
  p_caminho_xml text,
  p_lida jsonb,
  p_versao_leitor text,
  p_id_requisicao text
)
returns table (nota_id uuid, criada boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  nova uuid;
  situacao_final public.situacao_nota := p_situacao;
begin
  if p_situacao = 'lida' and exists (
    select 1 from privado.cancelamento_pendente c where c.escritorio_id = p_escritorio and c.chave = p_chave
  ) then
    situacao_final := 'cancelada';
  end if;

  insert into public.nota (escritorio_id, cliente_id, lote_id, chave, modelo, numero, serie, emitida_em,
    competencia, situacao, assinatura, valor_total, caminho_xml, lida, versao_leitor)
  values (p_escritorio, p_cliente, p_lote, p_chave, p_modelo, p_numero, p_serie, p_emitida_em,
    p_competencia, situacao_final, p_assinatura, p_valor_total, p_caminho_xml, p_lida, p_versao_leitor)
  on conflict (escritorio_id, chave) do nothing
  returning id into nova;

  if nova is null then
    return query select n.id, false from public.nota n where n.escritorio_id = p_escritorio and n.chave = p_chave;
    return;
  end if;

  delete from privado.cancelamento_pendente c where c.escritorio_id = p_escritorio and c.chave = p_chave;

  if situacao_final = 'lida' then
    perform public.fila_enviar('analises', jsonb_build_object(
      'notaId', nova, 'escritorioId', p_escritorio, 'idRequisicao', p_id_requisicao));
  end if;
  return query select nova, true;
end;
$$;

-- Evento de cancelamento: marca a nota se ela já existe (true) ou guarda para a nota que ainda vai chegar (false).
create function public.registrar_cancelamento(p_escritorio uuid, p_chave text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.nota n where n.escritorio_id = p_escritorio and n.chave = p_chave) then
    update public.nota set situacao = 'cancelada'
    where escritorio_id = p_escritorio and chave = p_chave and situacao <> 'cancelada';
    return true;
  end if;
  insert into privado.cancelamento_pendente (escritorio_id, chave) values (p_escritorio, p_chave)
  on conflict do nothing;
  return false;
end;
$$;

-- Retenção: XML guardado além do prazo do escritório. O worker apaga do Storage e depois marca aqui.
create function public.xmls_vencidos(p_limite integer default 500)
returns table (nota_id uuid, escritorio_id uuid, caminho_xml text)
language sql
stable
security definer
set search_path = ''
as $$
  select n.id, n.escritorio_id, n.caminho_xml
  from public.nota n
  join public.config_entrada c on c.escritorio_id = n.escritorio_id
  where n.caminho_xml is not null
    and n.xml_apagado_em is null
    and n.criado_em < now() - make_interval(days => c.retencao_dias)
  order by n.criado_em
  limit least(greatest(p_limite, 1), 5000);
$$;

create function public.marcar_xmls_apagados(p_notas uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  total integer;
begin
  update public.nota set xml_apagado_em = now()
  where id = any (p_notas) and caminho_xml is not null and xml_apagado_em is null;
  get diagnostics total = row_count;
  return total;
end;
$$;

-- Arquivo na quarentena também sai no prazo do escritório; a linha some junto com o arquivo.
create function public.quarentenas_vencidas(p_limite integer default 500)
returns table (quarentena_id uuid, escritorio_id uuid, caminho text)
language sql
stable
security definer
set search_path = ''
as $$
  select q.id, q.escritorio_id, q.caminho
  from public.quarentena q
  join public.config_entrada c on c.escritorio_id = q.escritorio_id
  where q.recebido_em < now() - make_interval(days => c.retencao_dias)
  order by q.recebido_em
  limit least(greatest(p_limite, 1), 5000);
$$;

create function public.apagar_quarentenas(p_itens uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  total integer;
begin
  delete from public.quarentena where id = any (p_itens);
  get diagnostics total = row_count;
  return total;
end;
$$;

/* ---------- Quem executa o quê ---------- */

revoke all on function public.trocar_apelido_entrada(uuid, text) from public, anon;
revoke all on function public.baixar_xml_da_nota(uuid) from public, anon;
revoke all on function public.liberar_quarentena(uuid, uuid, text) from public, anon;
revoke all on function public.lote_enviado(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.receber_lote(uuid, uuid, public.origem_lote, uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.email_ja_recebido(uuid, text) from public, anon, authenticated;
revoke all on function public.cadastrar_cliente_do_xml(uuid, text, text, text, public.regime_cliente, text, text, text) from public, anon, authenticated;
revoke all on function public.gravar_nota(uuid, uuid, uuid, text, public.modelo_nota, text, text, timestamptz, date, public.situacao_nota, public.assinatura_nota, numeric, text, jsonb, text, text) from public, anon, authenticated;
revoke all on function public.registrar_cancelamento(uuid, text) from public, anon, authenticated;
revoke all on function public.xmls_vencidos(integer) from public, anon, authenticated;
revoke all on function public.marcar_xmls_apagados(uuid[]) from public, anon, authenticated;
revoke all on function public.quarentenas_vencidas(integer) from public, anon, authenticated;
revoke all on function public.apagar_quarentenas(uuid[]) from public, anon, authenticated;

grant execute on function public.trocar_apelido_entrada(uuid, text) to authenticated, service_role;
grant execute on function public.baixar_xml_da_nota(uuid) to authenticated, service_role;
grant execute on function public.liberar_quarentena(uuid, uuid, text) to authenticated, service_role;
grant execute on function public.lote_enviado(uuid, uuid, text) to service_role;
grant execute on function public.receber_lote(uuid, uuid, public.origem_lote, uuid, text, text, text) to service_role;
grant execute on function public.email_ja_recebido(uuid, text) to service_role;
grant execute on function public.cadastrar_cliente_do_xml(uuid, text, text, text, public.regime_cliente, text, text, text) to service_role;
grant execute on function public.gravar_nota(uuid, uuid, uuid, text, public.modelo_nota, text, text, timestamptz, date, public.situacao_nota, public.assinatura_nota, numeric, text, jsonb, text, text) to service_role;
grant execute on function public.registrar_cancelamento(uuid, text) to service_role;
grant execute on function public.xmls_vencidos(integer) to service_role;
grant execute on function public.marcar_xmls_apagados(uuid[]) to service_role;
grant execute on function public.quarentenas_vencidas(integer) to service_role;
grant execute on function public.apagar_quarentenas(uuid[]) to service_role;

comment on function public.trocar_apelido_entrada(uuid, text) is 'rpc: o dono troca o apelido do e-mail de entrada (003)';
comment on function public.baixar_xml_da_nota(uuid) is 'rpc: caminho do XML da nota, com registro na trilha (003)';
comment on function public.liberar_quarentena(uuid, uuid, text) is 'rpc: libera um arquivo da quarentena e enfileira o lote (003)';

-- Resumo do lote: quantos arquivos de cada motivo foram para a quarentena, contando os já resolvidos.
-- Só números, e só dos escritórios de quem chama.
create function public.quarentena_por_motivo(p_lotes uuid[])
returns table (lote_id uuid, motivo public.motivo_quarentena, total integer)
language sql
stable
security definer
set search_path = ''
as $$
  select q.lote_id, q.motivo, count(*)::int
  from public.quarentena q
  where q.lote_id = any (p_lotes)
    and q.escritorio_id in (select privado.escritorios_do_usuario())
  group by q.lote_id, q.motivo;
$$;

revoke all on function public.quarentena_por_motivo(uuid[]) from public, anon;
grant execute on function public.quarentena_por_motivo(uuid[]) to authenticated, service_role;
comment on function public.quarentena_por_motivo(uuid[]) is 'rpc: quantos arquivos de cada motivo foram para a quarentena, por lote (003)';
