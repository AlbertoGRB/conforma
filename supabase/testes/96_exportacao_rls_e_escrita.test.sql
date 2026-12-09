-- Exportação (020), tabela: só o dono lê as do próprio escritório e ninguém escreve pelo cliente.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000096', 'authenticated', 'authenticated', 'dono-a96@teste.local', now(), '{"nome":"Dono A"}'),
  ('00000000-0000-0000-0000-000000000000', 'a2000000-0000-4000-8000-000000000096', 'authenticated', 'authenticated', 'analista-a96@teste.local', now(), '{"nome":"Analista A"}'),
  ('00000000-0000-0000-0000-000000000000', 'a3000000-0000-4000-8000-000000000096', 'authenticated', 'authenticated', 'leitura-a96@teste.local', now(), '{"nome":"Leitura A"}'),
  ('00000000-0000-0000-0000-000000000000', 'b1000000-0000-4000-8000-000000000096', 'authenticated', 'authenticated', 'dono-b96@teste.local', now(), '{"nome":"Dono B"}');
insert into public.escritorio (id, cnpj, nome) values
  ('ea000000-0000-4000-8000-000000000096', '91000001000191', 'Escritorio A'),
  ('eb000000-0000-4000-8000-000000000096', '91000002000136', 'Escritorio B');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000096', 'a1000000-0000-4000-8000-000000000096', 'dono', 'Dono A'),
  ('ea000000-0000-4000-8000-000000000096', 'a2000000-0000-4000-8000-000000000096', 'analista', 'Analista A'),
  ('ea000000-0000-4000-8000-000000000096', 'a3000000-0000-4000-8000-000000000096', 'leitura', 'Leitura A'),
  ('eb000000-0000-4000-8000-000000000096', 'b1000000-0000-4000-8000-000000000096', 'dono', 'Dono B');
insert into public.exportacao (id, escritorio_id, pedido_por) values
  ('11000000-0000-4000-8000-000000000096', 'ea000000-0000-4000-8000-000000000096', 'a1000000-0000-4000-8000-000000000096'),
  ('12000000-0000-4000-8000-000000000096', 'eb000000-0000-4000-8000-000000000096', 'b1000000-0000-4000-8000-000000000096');

set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000096","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.exportacao), 1, 'exportacao: o dono A vê só a do seu escritório');
select is((select count(*)::int from public.exportacao where escritorio_id = 'eb000000-0000-4000-8000-000000000096'), 0, 'exportacao: o dono A não lê a do B');
select throws_ok($$insert into public.exportacao (escritorio_id, pedido_por) values ('ea000000-0000-4000-8000-000000000096', 'a1000000-0000-4000-8000-000000000096')$$, '42501', null, 'exportacao: nem o dono insere direto');
select throws_ok($$update public.exportacao set situacao = 'pronta' where id = '11000000-0000-4000-8000-000000000096'$$, '42501', null, 'exportacao: nem o dono altera direto');
select throws_ok($$delete from public.exportacao where id = '11000000-0000-4000-8000-000000000096'$$, '42501', null, 'exportacao: nem o dono apaga direto');
reset role;

set local request.jwt.claims = '{"sub":"a2000000-0000-4000-8000-000000000096","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.exportacao), 0, 'exportacao: o analista não lê');
reset role;

set local request.jwt.claims = '{"sub":"a3000000-0000-4000-8000-000000000096","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.exportacao), 0, 'exportacao: a leitura não lê');
reset role;

set local request.jwt.claims = '{"sub":"b1000000-0000-4000-8000-000000000096","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.exportacao where escritorio_id = 'ea000000-0000-4000-8000-000000000096'), 0, 'exportacao: o dono B não lê a do A');
select is((select count(*)::int from public.exportacao), 1, 'exportacao: o dono B vê só a sua');
select throws_ok($$insert into public.exportacao (escritorio_id, pedido_por) values ('ea000000-0000-4000-8000-000000000096', 'b1000000-0000-4000-8000-000000000096')$$, '42501', null, 'exportacao: o B não cria no A');
reset role;

select is(has_table_privilege('anon', 'public.exportacao', 'select'), false, 'exportacao: anon não lê');
select is(has_any_column_privilege('anon', 'public.exportacao', 'select'), false, 'exportacao: anon não lê coluna nenhuma');
select is(has_table_privilege('authenticated', 'public.exportacao', 'insert, update, delete'), false, 'exportacao: authenticated não tem privilégio de escrita');

-- Um pedido em andamento por escritório
select throws_ok($$insert into public.exportacao (escritorio_id, pedido_por) values ('ea000000-0000-4000-8000-000000000096', 'a1000000-0000-4000-8000-000000000096')$$, '23505', null, 'exportacao: só um pedido em andamento por escritório');
update public.exportacao set situacao = 'falhou', erro = 'erro_ao_montar' where id = '11000000-0000-4000-8000-000000000096';
select lives_ok($$insert into public.exportacao (escritorio_id, pedido_por) values ('ea000000-0000-4000-8000-000000000096', 'a1000000-0000-4000-8000-000000000096')$$, 'exportacao: depois de terminar, outro pedido entra');
select throws_ok($$update public.exportacao set erro = 'Texto Livre com espaço' where id = '12000000-0000-4000-8000-000000000096'$$, '23514', null, 'exportacao: erro só aceita código curto');
select throws_ok($$update public.exportacao set situacao = 'pronta' where id = '12000000-0000-4000-8000-000000000096'$$, '23514', null, 'exportacao: pronta exige data de pronta e de vencimento');

select * from finish();
rollback;
