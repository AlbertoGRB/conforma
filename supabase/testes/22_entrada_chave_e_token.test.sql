-- Entrada de notas: chave única por escritório e token só em hash.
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

select throws_ok($$insert into public.nota (escritorio_id, cliente_id, lote_id, chave, modelo, numero, emitida_em, competencia, situacao, assinatura, valor_total, lida, versao_leitor) values ('ea000000-0000-4000-8000-000000000001', 'ca000000-0000-4000-8000-000000000001', '1a000000-0000-4000-8000-000000000001', '35261191000003000180550010000000011000000011', 'nfe', '1', now(), '2026-11-01', 'lida', 'valida', 1, '{}', 'v')$$, '23505', null, 'a mesma chave no mesmo escritório é recusada');
select lives_ok($$insert into public.nota (escritorio_id, cliente_id, lote_id, chave, modelo, numero, emitida_em, competencia, situacao, assinatura, valor_total, lida, versao_leitor) values ('eb000000-0000-4000-8000-000000000001', 'cb000000-0000-4000-8000-000000000001', '1b000000-0000-4000-8000-000000000001', '35261191000003000180550010000000011000000011', 'nfe', '1', now(), '2026-11-01', 'lida', 'valida', 1, '{}', 'v')$$, 'a mesma chave em outro escritório é aceita');
select throws_ok($$insert into public.nota (escritorio_id, cliente_id, lote_id, chave, modelo, numero, emitida_em, competencia, situacao, assinatura, valor_total, lida, versao_leitor) values ('ea000000-0000-4000-8000-000000000001', 'cb000000-0000-4000-8000-000000000001', '1a000000-0000-4000-8000-000000000001', 'outra-chave', 'nfe', '1', now(), '2026-11-01', 'lida', 'valida', 1, '{}', 'v')$$, '23503', null, 'a nota não aponta para cliente de outro escritório');

select throws_ok($$insert into public.link_envio (escritorio_id, cliente_id, token_hash, expira_em) values ('ea000000-0000-4000-8000-000000000001', 'ca000000-0000-4000-8000-000000000001', 'token-em-claro-nunca', now() + interval '5 days')$$, '23514', null, 'o banco só aceita o token em hash SHA-256 hexadecimal');
select throws_ok($$insert into public.link_envio (escritorio_id, cliente_id, token_hash, expira_em) values ('ea000000-0000-4000-8000-000000000001', 'ca000000-0000-4000-8000-000000000001', upper(encode(sha256('x'::bytea), 'hex')), now() + interval '5 days')$$, '23514', null, 'o hash tem de estar em minúsculas');
select throws_ok($$insert into public.link_envio (escritorio_id, cliente_id, token_hash, expira_em) values ('ea000000-0000-4000-8000-000000000001', 'ca000000-0000-4000-8000-000000000001', encode(sha256('token-a'::bytea), 'hex'), now() + interval '5 days')$$, '23505', null, 'o hash do token é único');
select is((select count(*)::int from information_schema.columns where table_schema = 'public' and table_name = 'link_envio' and column_name in ('token', 'url')), 0, 'link_envio não tem coluna para o token em claro');
select is((select token_hash from public.link_envio where id = '4a000000-0000-4000-8000-000000000001'), encode(sha256('token-a'::bytea), 'hex'), 'o link se acha pelo SHA-256 do token');

select throws_ok($$insert into public.config_entrada (escritorio_id, apelido) values ('eb000000-0000-4000-8000-000000000001', 'xyz-1234')$$, '23505', null, 'cada escritório tem uma só configuração');
select throws_ok($$update public.config_entrada set apelido = (select apelido from public.config_entrada where escritorio_id = 'ea000000-0000-4000-8000-000000000001') where escritorio_id = 'eb000000-0000-4000-8000-000000000001'$$, '23505', null, 'o apelido é único entre escritórios');
select throws_ok($$update public.config_entrada set apelido = 'Com Espaço' where escritorio_id = 'eb000000-0000-4000-8000-000000000001'$$, '23514', null, 'o apelido segue o formato do endereço');

select * from finish();
rollback;
