-- Entrada de notas: papéis. Dono e analista escrevem o que a spec manda; leitura só lê; o resto é do servidor.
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

select is(testes.afetadas($$update public.config_entrada set retencao_dias = 60, dia_pedido = 5, pedido_ligado = true where escritorio_id = 'ea000000-0000-4000-8000-000000000001'$$), 1, 'dono muda retenção, dia e pedido');
select throws_ok($$update public.config_entrada set retencao_dias = 45 where escritorio_id = 'ea000000-0000-4000-8000-000000000001'$$, '23514', null, 'retenção só aceita 30, 60 ou 90');
select throws_ok($$update public.config_entrada set dia_pedido = 31 where escritorio_id = 'ea000000-0000-4000-8000-000000000001'$$, '23514', null, 'dia do pedido vai de 1 a 28');
select throws_ok($$update public.config_entrada set apelido = 'meu-apelido' where escritorio_id = 'ea000000-0000-4000-8000-000000000001'$$, '42501', null, 'o apelido só muda pela função');
select lives_ok($$insert into public.lote (escritorio_id, origem, criado_por) values ('ea000000-0000-4000-8000-000000000001', 'upload', 'a1000000-0000-4000-8000-000000000001')$$, 'dono abre um lote de upload');
select lives_ok($$insert into public.link_envio (escritorio_id, cliente_id, token_hash, expira_em, criado_por) values ('ea000000-0000-4000-8000-000000000001', 'ca000000-0000-4000-8000-000000000001', repeat('b', 64), now() + interval '30 days', 'a1000000-0000-4000-8000-000000000001')$$, 'dono cria link de 30 dias');
select throws_ok($$select token_hash from public.link_envio$$, '42501', null, 'o hash do token não é legível pela sessão');
select throws_ok($$select caminho_xml from public.nota$$, '42501', null, 'o caminho do XML não é legível pela sessão');
select matches((select public.trocar_apelido_entrada('ea000000-0000-4000-8000-000000000001', 'minha-casa')), '^minha-casa-[0-9a-f]{8}$', 'o apelido novo leva a base e 8 caracteres');

-- Analista do A
reset role;
set local request.jwt.claims = '{"sub":"a2000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;

select is(testes.afetadas($$update public.config_entrada set email_ligado = false where escritorio_id = 'ea000000-0000-4000-8000-000000000001'$$), 0, 'analista não mexe na configuração');
select throws_ok($$select * from public.trocar_apelido_entrada('ea000000-0000-4000-8000-000000000001')$$, '42501', null, 'analista não troca o apelido');
select lives_ok($$insert into public.lote (escritorio_id, origem, criado_por) values ('ea000000-0000-4000-8000-000000000001', 'upload', 'a2000000-0000-4000-8000-000000000001')$$, 'analista abre um lote de upload');
select throws_ok($$insert into public.lote (escritorio_id, origem, criado_por) values ('ea000000-0000-4000-8000-000000000001', 'email', 'a2000000-0000-4000-8000-000000000001')$$, '42501', null, 'lote de e-mail só o servidor cria');
select throws_ok($$insert into public.lote (escritorio_id, origem, criado_por) values ('ea000000-0000-4000-8000-000000000001', 'upload', 'a1000000-0000-4000-8000-000000000001')$$, '42501', null, 'o lote leva o nome de quem abriu');
select throws_ok($$insert into public.lote (escritorio_id, origem, criado_por, situacao) values ('ea000000-0000-4000-8000-000000000001', 'upload', 'a2000000-0000-4000-8000-000000000001', 'concluido')$$, '42501', null, 'a pessoa não escolhe a situação do lote');
select lives_ok($$insert into public.link_envio (escritorio_id, cliente_id, token_hash, expira_em, criado_por) values ('ea000000-0000-4000-8000-000000000001', 'ca000000-0000-4000-8000-000000000001', repeat('c', 64), now() + interval '5 days', 'a2000000-0000-4000-8000-000000000001')$$, 'analista cria link');
select throws_ok($$insert into public.link_envio (escritorio_id, cliente_id, token_hash, expira_em, criado_por) values ('ea000000-0000-4000-8000-000000000001', 'ca000000-0000-4000-8000-000000000001', repeat('d', 64), now() + interval '90 days', 'a2000000-0000-4000-8000-000000000001')$$, '42501', null, 'link com mais de 31 dias é recusado');
select throws_ok($$insert into public.link_envio (escritorio_id, cliente_id, token_hash, expira_em, criado_por) values ('ea000000-0000-4000-8000-000000000001', 'cb000000-0000-4000-8000-000000000001', repeat('e', 64), now() + interval '5 days', 'a2000000-0000-4000-8000-000000000001')$$, '23503', null, 'link não aponta para cliente de outro escritório');
select is(testes.afetadas($$update public.link_envio set revogado_em = now() where id = '4a000000-0000-4000-8000-000000000001'$$), 1, 'analista revoga o link');
select is(testes.afetadas($$update public.link_envio set revogado_em = null where id = '4a000000-0000-4000-8000-000000000001'$$), 0, 'link revogado não volta');
select is(testes.afetadas($$update public.quarentena set resolvido_em = now(), resolvido_por = 'a2000000-0000-4000-8000-000000000001', resolucao = 'descartada' where id = '3a000000-0000-4000-8000-000000000001'$$), 1, 'analista descarta da quarentena');
select is(testes.afetadas($$update public.quarentena set resolucao = 'liberada' where id = '3a000000-0000-4000-8000-000000000001'$$), 0, 'quarentena resolvida não muda mais');

-- Leitura do A
reset role;
set local request.jwt.claims = '{"sub":"a3000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;

select is((select count(*)::int from public.config_entrada), 1, 'leitura vê a configuração');
select is((select count(*)::int from public.lote), 3, 'leitura vê os lotes');
select is((select count(*)::int from public.nota), 1, 'leitura vê as notas');
select is((select count(*)::int from public.quarentena), 0, 'leitura não vê a quarentena');
select is((select count(*)::int from public.link_envio), 0, 'leitura não vê os links');
select is(testes.afetadas($$update public.config_entrada set email_ligado = false where escritorio_id = 'ea000000-0000-4000-8000-000000000001'$$), 0, 'leitura não mexe na configuração');
select throws_ok($$insert into public.lote (escritorio_id, origem, criado_por) values ('ea000000-0000-4000-8000-000000000001', 'upload', 'a3000000-0000-4000-8000-000000000001')$$, '42501', null, 'leitura não abre lote');
select throws_ok($$insert into public.link_envio (escritorio_id, cliente_id, token_hash, expira_em, criado_por) values ('ea000000-0000-4000-8000-000000000001', 'ca000000-0000-4000-8000-000000000001', repeat('f', 64), now() + interval '5 days', 'a3000000-0000-4000-8000-000000000001')$$, '42501', null, 'leitura não cria link');
select is((select public.baixar_xml_da_nota('2a000000-0000-4000-8000-000000000001')), null, 'leitura não baixa XML');

select * from finish();
rollback;
