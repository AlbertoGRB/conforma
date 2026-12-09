-- Bucket privado marcas: só o dono do escritório grava na pasta dele; membros leem; os outros não veem.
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
  ('00000000-0000-0000-0000-000000000000', 'b1000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'dono-b@teste.local', now(), '{"nome":"Dono B"}');
insert into public.escritorio (id, cnpj, nome) values
  ('ea000000-0000-4000-8000-000000000001', '91000001000191', 'Escritorio A'),
  ('eb000000-0000-4000-8000-000000000001', '91000002000136', 'Escritorio B');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'dono', 'Dono A'),
  ('ea000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'analista', 'Analista A'),
  ('ea000000-0000-4000-8000-000000000001', 'a3000000-0000-4000-8000-000000000001', 'leitura', 'Leitura A'),
  ('eb000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', 'dono', 'Dono B');

-- um logo do B já guardado, posto pelo servidor
insert into storage.objects (bucket_id, name) values ('marcas', 'eb000000-0000-4000-8000-000000000001/logo.png');

select is((select public from storage.buckets where id = 'marcas'), false, 'o bucket é privado');

-- dono do A
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select lives_ok($$insert into storage.objects (bucket_id, name, owner_id) values ('marcas', 'ea000000-0000-4000-8000-000000000001/logo.png', 'a1000000-0000-4000-8000-000000000001')$$, 'dono grava o logo na própria pasta');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('marcas', 'eb000000-0000-4000-8000-000000000001/logo.webp')$$, '42501', null, 'dono do A não grava na pasta do B');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('marcas', 'ea000000-0000-4000-8000-000000000001/outro.exe')$$, '42501', null, 'só o nome logo.png, jpg ou webp é aceito');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('marcas', 'ea000000-0000-4000-8000-000000000001/sub/logo.png')$$, '42501', null, 'subpasta não é aceita');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('marcas', 'logo.png')$$, '42501', null, 'arquivo fora de uma pasta de escritório não é aceito');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('marcas', 'nao-e-uuid/logo.png')$$, '42501', null, 'pasta que não é UUID não é aceita');
select is((select count(*)::int from storage.objects where bucket_id = 'marcas'), 1, 'dono do A vê só o logo do A');
select is(testes.afetadas($$update storage.objects set name = 'ea000000-0000-4000-8000-000000000001/logo.jpg' where name = 'eb000000-0000-4000-8000-000000000001/logo.png'$$), 0, 'dono do A não renomeia o logo do B');
select is(testes.afetadas($$update storage.objects set name = 'ea000000-0000-4000-8000-000000000001/logo.jpg' where name = 'ea000000-0000-4000-8000-000000000001/logo.png'$$), 1, 'dono troca o próprio logo');

-- analista e leitura leem, não gravam
reset role;
set local request.jwt.claims = '{"sub":"a2000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from storage.objects where bucket_id = 'marcas'), 1, 'analista lê o logo do escritório');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('marcas', 'ea000000-0000-4000-8000-000000000001/logo.webp')$$, '42501', null, 'analista não grava o logo');

reset role;
set local request.jwt.claims = '{"sub":"a3000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from storage.objects where bucket_id = 'marcas'), 1, 'leitura lê o logo');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('marcas', 'ea000000-0000-4000-8000-000000000001/logo.webp')$$, '42501', null, 'leitura não grava o logo');

-- dono do B
reset role;
set local request.jwt.claims = '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from storage.objects where bucket_id = 'marcas' and name like 'ea000000%'), 0, 'dono do B não vê o logo do A');
select is((select count(*)::int from storage.objects where bucket_id = 'marcas'), 1, 'dono do B vê só o logo do B');

-- anon
reset role;
set local role anon;
select is((select count(*)::int from storage.objects where bucket_id = 'marcas'), 0, 'anon não vê nenhum logo');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('marcas', 'ea000000-0000-4000-8000-000000000001/logo.png')$$, '42501', null, 'anon não grava');

select * from finish();
rollback;
