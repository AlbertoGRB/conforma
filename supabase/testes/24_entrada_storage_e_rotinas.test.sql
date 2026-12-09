-- Entrada de notas: buckets privados, quem executa o quê e rotinas do pg_cron.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create schema testes;
grant usage on schema testes to anon, authenticated, service_role;
create function testes.afetadas(consulta text) returns int language plpgsql as $f$
declare n int;
begin execute consulta; get diagnostics n = row_count; return n; end;
$f$;
grant execute on function testes.afetadas(text) to anon, authenticated, service_role;

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'dono-a@teste.local', now(), '{"nome":"Dono A"}'),
  ('00000000-0000-0000-0000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'analista-a@teste.local', now(), '{"nome":"Analista A"}'),
  ('00000000-0000-0000-0000-000000000000', 'a3000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'leitura-a@teste.local', now(), '{"nome":"Leitura A"}'),
  ('00000000-0000-0000-0000-000000000000', 'b1000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'dono-b@teste.local', now(), '{"nome":"Dono B"}'),
  ('00000000-0000-0000-0000-000000000000', 'f1000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'forasteiro@teste.local', now(), '{"nome":"Forasteiro"}');
insert into public.escritorio (id, cnpj, nome) values
  ('ea000000-0000-4000-8000-000000000001', '91000001000191', 'Contábil Ação & Cia'),
  ('eb000000-0000-4000-8000-000000000001', '91000002000136', 'Escritorio B');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'dono', 'Dono A'),
  ('ea000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'analista', 'Analista A'),
  ('ea000000-0000-4000-8000-000000000001', 'a3000000-0000-4000-8000-000000000001', 'leitura', 'Leitura A'),
  ('eb000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', 'dono', 'Dono B');
insert into public.cliente (id, escritorio_id, cnpj, razao_social, origem) values
  ('ca000000-0000-4000-8000-000000000001', 'ea000000-0000-4000-8000-000000000001', '91000003000180', 'Cliente A', 'manual'),
  ('cb000000-0000-4000-8000-000000000001', 'eb000000-0000-4000-8000-000000000001', '91000004000125', 'Cliente B', 'manual');
insert into public.lote (id, escritorio_id, origem, situacao) values
  ('1a000000-0000-4000-8000-000000000001', 'ea000000-0000-4000-8000-000000000001', 'upload', 'concluido'),
  ('1b000000-0000-4000-8000-000000000001', 'eb000000-0000-4000-8000-000000000001', 'upload', 'concluido');
insert into public.nota (id, escritorio_id, cliente_id, lote_id, chave, modelo, numero, emitida_em, competencia,
  situacao, assinatura, valor_total, caminho_xml, lida, versao_leitor) values
  ('2a000000-0000-4000-8000-000000000001', 'ea000000-0000-4000-8000-000000000001', 'ca000000-0000-4000-8000-000000000001',
   '1a000000-0000-4000-8000-000000000001', '35261191000003000180550010000000011000000011', 'nfe', '1',
   '2026-11-05T10:00:00-03:00', '2026-11-01', 'lida', 'valida', 100.00, 'ea000000-0000-4000-8000-000000000001/a.xml', '{}', 'teste-1'),
  ('2b000000-0000-4000-8000-000000000001', 'eb000000-0000-4000-8000-000000000001', 'cb000000-0000-4000-8000-000000000001',
   '1b000000-0000-4000-8000-000000000001', '35261191000004000125550010000000011000000012', 'nfe', '1',
   '2026-11-05T10:00:00-03:00', '2026-11-01', 'lida', 'valida', 100.00, 'eb000000-0000-4000-8000-000000000001/b.xml', '{}', 'teste-1');
insert into public.quarentena (id, escritorio_id, lote_id, origem, motivo, nome_arquivo, caminho) values
  ('3a000000-0000-4000-8000-000000000001', 'ea000000-0000-4000-8000-000000000001', '1a000000-0000-4000-8000-000000000001', 'email', 'assinatura_invalida', 'a.xml', 'ea000000-0000-4000-8000-000000000001/q/a.xml'),
  ('3b000000-0000-4000-8000-000000000001', 'eb000000-0000-4000-8000-000000000001', '1b000000-0000-4000-8000-000000000001', 'email', 'assinatura_invalida', 'b.xml', 'eb000000-0000-4000-8000-000000000001/q/b.xml');
insert into public.link_envio (id, escritorio_id, cliente_id, token_hash, expira_em, criado_por) values
  ('4a000000-0000-4000-8000-000000000001', 'ea000000-0000-4000-8000-000000000001', 'ca000000-0000-4000-8000-000000000001',
   encode(sha256('token-a'::bytea), 'hex'), now() + interval '10 days', 'a1000000-0000-4000-8000-000000000001'),
  ('4b000000-0000-4000-8000-000000000001', 'eb000000-0000-4000-8000-000000000001', 'cb000000-0000-4000-8000-000000000001',
   encode(sha256('token-b'::bytea), 'hex'), now() + interval '10 days', 'b1000000-0000-4000-8000-000000000001');

-- Buckets
select is((select public from storage.buckets where id = 'entrada'), false, 'o bucket entrada é privado');
select is((select public from storage.buckets where id = 'xml'), false, 'o bucket xml é privado');
select is((select file_size_limit from storage.buckets where id = 'entrada'), 104857600::bigint, 'entrada aceita até 100 MB');
select is((select file_size_limit from storage.buckets where id = 'xml'), 5242880::bigint, 'xml aceita até 5 MB');
select ok((select allowed_mime_types from storage.buckets where id = 'entrada') @> array['application/zip', 'text/xml'], 'entrada aceita ZIP e XML');
select is((select count(*)::int from pg_policies where schemaname = 'storage' and tablename = 'objects' and (qual like '%''entrada''%' or with_check like '%''entrada''%' or qual like '%''xml''%' or with_check like '%''xml''%')), 0, 'nenhuma política abre entrada ou xml: só o service_role acessa');

insert into storage.objects (bucket_id, name) values
  ('entrada', 'ea000000-0000-4000-8000-000000000001/1a000000-0000-4000-8000-000000000001/0001-a.zip'),
  ('xml', 'ea000000-0000-4000-8000-000000000001/a.xml');

set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from storage.objects where bucket_id in ('entrada', 'xml')), 0, 'nem o dono do escritório lê entrada e xml pela sessão');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('entrada', 'ea000000-0000-4000-8000-000000000001/x/0001-b.zip')$$, '42501', null, 'a sessão não grava em entrada');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('xml', 'ea000000-0000-4000-8000-000000000001/b.xml')$$, '42501', null, 'a sessão não grava em xml');
select is(testes.afetadas($$update storage.objects set name = name || 'x' where bucket_id in ('entrada', 'xml')$$), 0, 'a sessão não renomeia nada em entrada nem em xml');
reset role;
set local role anon;
select is((select count(*)::int from storage.objects where bucket_id in ('entrada', 'xml')), 0, 'anon não lê entrada e xml');
reset role;
set local role service_role;
select is((select count(*)::int from storage.objects where bucket_id in ('entrada', 'xml') and name like 'ea000000-0000-4000-8000-000000000001/%'), 2, 'o service_role lê os dois buckets');
reset role;

-- Quem executa o quê
select is(has_function_privilege('authenticated', 'public.trocar_apelido_entrada(uuid, text)', 'execute'), true, 'authenticated troca o apelido (a função confere o dono)');
select is(has_function_privilege('authenticated', 'public.baixar_xml_da_nota(uuid)', 'execute'), true, 'authenticated pede o caminho do XML');
select is(has_function_privilege('authenticated', 'public.liberar_quarentena(uuid, uuid, text)', 'execute'), true, 'authenticated libera da quarentena');
select is(has_function_privilege('anon', 'public.baixar_xml_da_nota(uuid)', 'execute'), false, 'anon não baixa XML');
select is(has_function_privilege('authenticated', 'public.lote_enviado(uuid, uuid, text)', 'execute'), false, 'lote_enviado é só do servidor');
select is(has_function_privilege('authenticated', 'public.receber_lote(uuid, uuid, public.origem_lote, uuid, text, text, text)', 'execute'), false, 'receber_lote é só do servidor');
select is(has_function_privilege('authenticated', 'public.email_ja_recebido(uuid, text)', 'execute'), false, 'email_ja_recebido é só do servidor');
select is(has_function_privilege('authenticated', 'public.cadastrar_cliente_do_xml(uuid, text, text, text, public.regime_cliente, text, text, text)', 'execute'), false, 'o cadastro automático é só do servidor');
select is(has_function_privilege('authenticated', 'public.gravar_nota(uuid, uuid, uuid, text, public.modelo_nota, text, text, timestamptz, date, public.situacao_nota, public.assinatura_nota, numeric, text, jsonb, text, text)', 'execute'), false, 'gravar_nota é só do servidor');
select is(has_function_privilege('authenticated', 'public.registrar_cancelamento(uuid, text)', 'execute'), false, 'registrar_cancelamento é só do servidor');
select is(has_function_privilege('authenticated', 'public.xmls_vencidos(integer)', 'execute'), false, 'xmls_vencidos é só do servidor');
select is(has_function_privilege('authenticated', 'public.marcar_xmls_apagados(uuid[])', 'execute'), false, 'marcar_xmls_apagados é só do servidor');
select is(has_function_privilege('authenticated', 'public.quarentenas_vencidas(integer)', 'execute'), false, 'quarentenas_vencidas é só do servidor');
select is(has_function_privilege('authenticated', 'public.apagar_quarentenas(uuid[])', 'execute'), false, 'apagar_quarentenas é só do servidor');
select is(has_function_privilege('service_role', 'public.gravar_nota(uuid, uuid, uuid, text, public.modelo_nota, text, text, timestamptz, date, public.situacao_nota, public.assinatura_nota, numeric, text, jsonb, text, text)', 'execute'), true, 'o service_role grava a nota');
select ok(
  array['baixar_xml_da_nota', 'liberar_quarentena', 'quarentena_por_motivo', 'trocar_apelido_entrada'] <@
    array(select p.proname::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and has_function_privilege('authenticated', p.oid, 'execute')),
  'authenticated executa as quatro funções da 003');
select is(
  array(select p.proname::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and has_function_privilege('authenticated', p.oid, 'execute')
      and coalesce(obj_description(p.oid, 'pg_proc'), '') not like 'rpc: %' order by 1),
  array[]::text[], 'toda função aberta para authenticated segue marcada como rpc');
select is((select count(*)::int from privado.cancelamento_pendente), 0, 'cancelamento_pendente existe e começa vazia');
select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'privado' and c.relname in ('cancelamento_pendente', 'email_recebido')
    and has_table_privilege('authenticated', c.oid, 'select, insert, update, delete')), 0, 'authenticated não acessa as tabelas privadas da entrada');

-- Rotinas do pg_cron: enfileiram na fila rotinas e nascem desligadas
select is((select count(*)::int from cron.job where jobname in ('apagar-xml-vencido', 'pedir-notas', 'limpar-email-recebido')), 3, 'as três rotinas existem');
select is((select count(*)::int from cron.job where jobname in ('apagar-xml-vencido', 'pedir-notas', 'limpar-email-recebido') and active), 0, 'e nascem desligadas');
select is((select schedule from cron.job where jobname = 'pedir-notas'), '0 11 * * *', 'o pedido sai às 8h de Brasília (11h UTC)');
select matches((select command from cron.job where jobname = 'apagar-xml-vencido'), 'fila_enviar\(''rotinas''.*apagar_xml_vencido', 'a retenção enfileira a rotina apagar_xml_vencido');
select matches((select command from cron.job where jobname = 'pedir-notas'), 'fila_enviar\(''rotinas''.*pedir_notas', 'o pedido enfileira a rotina pedir_notas');

-- A rotina de fato entra na fila e a mensagem tem o formato que o worker lê
select lives_ok($$select public.fila_enviar('rotinas', '{"rotina": "apagar_xml_vencido"}'::jsonb)$$, 'o comando da rotina é executável');
select ok(exists (select 1 from pgmq.q_rotinas where message ->> 'rotina' = 'apagar_xml_vencido'), 'a mensagem { rotina } chega na fila rotinas');

select * from finish();
rollback;
