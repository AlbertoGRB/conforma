-- Entrada de notas: isolamento entre escritórios nas cinco tabelas e nas funções.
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

-- Dono do A
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;

select is((select count(*)::int from public.config_entrada), 1, 'dono A vê só a própria configuração de entrada');
select is((select count(*)::int from public.lote), 1, 'dono A vê só o próprio lote');
select is((select count(*)::int from public.nota), 1, 'dono A vê só a própria nota');
select is((select count(*)::int from public.quarentena), 1, 'dono A vê só a própria quarentena');
select is((select count(*)::int from public.link_envio), 1, 'dono A vê só o próprio link');

select is((select count(*)::int from public.config_entrada where escritorio_id = 'eb000000-0000-4000-8000-000000000001'), 0, 'config_entrada: A não lê B');
select is(testes.afetadas($$update public.config_entrada set email_ligado = false where escritorio_id = 'eb000000-0000-4000-8000-000000000001'$$), 0, 'config_entrada: A não altera B');

select is((select count(*)::int from public.lote where escritorio_id = 'eb000000-0000-4000-8000-000000000001'), 0, 'lote: A não lê B');
select throws_ok($$insert into public.lote (escritorio_id, origem, criado_por) values ('eb000000-0000-4000-8000-000000000001', 'upload', 'a1000000-0000-4000-8000-000000000001')$$, '42501', null, 'lote: A não cria em B');
select throws_ok($$update public.lote set situacao = 'falhou' where id = '1b000000-0000-4000-8000-000000000001'$$, '42501', null, 'lote: ninguém altera lote pela API');
select throws_ok($$delete from public.lote where id = '1b000000-0000-4000-8000-000000000001'$$, '42501', null, 'lote: ninguém apaga lote pela API');

select is((select count(*)::int from public.nota where escritorio_id = 'eb000000-0000-4000-8000-000000000001'), 0, 'nota: A não lê B');
select throws_ok($$insert into public.nota (escritorio_id, cliente_id, chave, modelo, numero, emitida_em, competencia, situacao, assinatura, valor_total, lida, versao_leitor) values ('ea000000-0000-4000-8000-000000000001', 'ca000000-0000-4000-8000-000000000001', 'x', 'nfe', '1', now(), '2026-11-01', 'lida', 'valida', 1, '{}', 'v')$$, '42501', null, 'nota: ninguém grava nota pela API');
select throws_ok($$update public.nota set situacao = 'cancelada' where id = '2b000000-0000-4000-8000-000000000001'$$, '42501', null, 'nota: ninguém altera nota pela API');

select is((select count(*)::int from public.quarentena where escritorio_id = 'eb000000-0000-4000-8000-000000000001'), 0, 'quarentena: A não lê B');
select is(testes.afetadas($$update public.quarentena set resolvido_em = now(), resolvido_por = 'a1000000-0000-4000-8000-000000000001', resolucao = 'descartada' where id = '3b000000-0000-4000-8000-000000000001'$$), 0, 'quarentena: A não descarta a do B');

select is((select count(*)::int from public.link_envio where escritorio_id = 'eb000000-0000-4000-8000-000000000001'), 0, 'link_envio: A não lê B');
select throws_ok($$insert into public.link_envio (escritorio_id, cliente_id, token_hash, expira_em, criado_por) values ('eb000000-0000-4000-8000-000000000001', 'cb000000-0000-4000-8000-000000000001', repeat('a', 64), now() + interval '5 days', 'a1000000-0000-4000-8000-000000000001')$$, '42501', null, 'link_envio: A não cria link em B');
select is(testes.afetadas($$update public.link_envio set revogado_em = now() where id = '4b000000-0000-4000-8000-000000000001'$$), 0, 'link_envio: A não revoga o link do B');

select throws_ok($$select * from public.trocar_apelido_entrada('eb000000-0000-4000-8000-000000000001')$$, '42501', null, 'A não troca o apelido do B');
select is((select public.baixar_xml_da_nota('2b000000-0000-4000-8000-000000000001')), null, 'A não baixa o XML do B (nulo, sem revelar a nota)');
select is((select public.liberar_quarentena('3b000000-0000-4000-8000-000000000001', gen_random_uuid(), 'x')), null, 'A não libera a quarentena do B');

-- Dono do B
reset role;
set local request.jwt.claims = '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;

select is((select count(*)::int from public.config_entrada), 1, 'dono B vê só a própria configuração');
select is((select count(*)::int from public.lote where escritorio_id = 'ea000000-0000-4000-8000-000000000001'), 0, 'lote: B não lê A');
select is((select count(*)::int from public.nota where escritorio_id = 'ea000000-0000-4000-8000-000000000001'), 0, 'nota: B não lê A');
select is((select count(*)::int from public.quarentena where escritorio_id = 'ea000000-0000-4000-8000-000000000001'), 0, 'quarentena: B não lê A');
select is((select count(*)::int from public.link_envio where escritorio_id = 'ea000000-0000-4000-8000-000000000001'), 0, 'link_envio: B não lê A');

-- Quem não tem escritório
reset role;
set local request.jwt.claims = '{"sub":"f1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;

select is((select count(*)::int from public.config_entrada), 0, 'sem escritório: nenhuma configuração');
select is((select count(*)::int from public.lote), 0, 'sem escritório: nenhum lote');
select is((select count(*)::int from public.nota), 0, 'sem escritório: nenhuma nota');
select is((select count(*)::int from public.quarentena), 0, 'sem escritório: nenhuma quarentena');
select is((select count(*)::int from public.link_envio), 0, 'sem escritório: nenhum link');

-- anon
reset role;
set local role anon;
select throws_ok($$select * from public.config_entrada$$, '42501', null, 'anon não lê config_entrada');
select throws_ok($$select * from public.lote$$, '42501', null, 'anon não lê lote');
select throws_ok($$select * from public.nota$$, '42501', null, 'anon não lê nota');
select throws_ok($$select * from public.quarentena$$, '42501', null, 'anon não lê quarentena');
select throws_ok($$select * from public.link_envio$$, '42501', null, 'anon não lê link_envio');

select * from finish();
rollback;
