-- Papéis: leitura não escreve, analista não gerencia equipe nem escritório, dono faz tudo.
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
  ('00000000-0000-0000-0000-000000000000', 'a3000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'leitura-a@teste.local', now(), '{"nome":"Leitura A"}');

insert into public.escritorio (id, cnpj, nome) values
  ('ea000000-0000-4000-8000-000000000001', '91000001000191', 'Escritorio A');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'dono', 'Dono A'),
  ('ea000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'analista', 'Analista A'),
  ('ea000000-0000-4000-8000-000000000001', 'a3000000-0000-4000-8000-000000000001', 'leitura', 'Leitura A');
insert into public.cliente (id, escritorio_id, cnpj, razao_social, origem) values
  ('ca000000-0000-4000-8000-000000000001', 'ea000000-0000-4000-8000-000000000001', '91000003000180', 'Cliente A', 'manual'),
  ('ca000000-0000-4000-8000-000000000002', 'ea000000-0000-4000-8000-000000000001', '91000004000125', 'Cliente A2', 'manual');
insert into public.contato_cliente (id, escritorio_id, cliente_id, nome) values
  ('da000000-0000-4000-8000-000000000001', 'ea000000-0000-4000-8000-000000000001', 'ca000000-0000-4000-8000-000000000001', 'Contato A'),
  ('da000000-0000-4000-8000-000000000002', 'ea000000-0000-4000-8000-000000000001', 'ca000000-0000-4000-8000-000000000001', 'Contato A2');
insert into public.convite (id, escritorio_id, email, papel, token_hash, expira_em) values
  ('1a000000-0000-4000-8000-000000000001', 'ea000000-0000-4000-8000-000000000001', 'novo@teste.local', 'analista', 'hash-a', now() + interval '7 days');

-- ---------- leitura: só vê ----------
reset role;
set local request.jwt.claims = '{"sub":"a3000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;

select is((select count(*)::int from public.cliente), 2, 'leitura vê os clientes');
select is((select count(*)::int from public.contato_cliente), 2, 'leitura vê os contatos');
select is((select count(*)::int from public.membro), 3, 'leitura vê a equipe');
select throws_ok($$insert into public.cliente (escritorio_id, cnpj, razao_social, origem) values ('ea000000-0000-4000-8000-000000000001', '91000005000170', 'Novo', 'manual')$$, '42501', null, 'leitura não cria cliente');
select is(testes.afetadas($$update public.cliente set razao_social = 'x'$$), 0, 'leitura não altera cliente');
select is(testes.afetadas($$delete from public.cliente$$), 0, 'leitura não apaga cliente');
select throws_ok($$insert into public.contato_cliente (escritorio_id, cliente_id, nome) values ('ea000000-0000-4000-8000-000000000001', 'ca000000-0000-4000-8000-000000000001', 'Novo')$$, '42501', null, 'leitura não cria contato');
select is(testes.afetadas($$update public.contato_cliente set nome = 'x'$$), 0, 'leitura não altera contato');
select is(testes.afetadas($$delete from public.contato_cliente$$), 0, 'leitura não apaga contato');
select is(testes.afetadas($$update public.escritorio set nome = 'x'$$), 0, 'leitura não altera o escritório');
select is(testes.afetadas($$update public.membro set papel = 'dono'$$), 0, 'leitura não se promove nem altera a equipe');
select is(testes.afetadas($$delete from public.membro$$), 0, 'leitura não remove ninguém');
select throws_ok($$insert into public.convite (escritorio_id, email, papel, token_hash, expira_em, criado_por) values ('ea000000-0000-4000-8000-000000000001', 'x@teste.local', 'leitura', 'h', now() + interval '7 days', 'a3000000-0000-4000-8000-000000000001')$$, '42501', null, 'leitura não convida');
select is((select count(*)::int from public.convite), 0, 'leitura não vê convites');
select throws_ok($$insert into public.aceite_termos (escritorio_id, usuario_id, documento, versao) values ('ea000000-0000-4000-8000-000000000001', 'a3000000-0000-4000-8000-000000000001', 'dpa', '2')$$, '42501', null, 'leitura não aceita termos pelo escritório');
select is((select count(*)::int from public.evento_auditoria), 0, 'leitura não vê a trilha');

-- ---------- analista: clientes e contatos, nada de equipe ----------
reset role;
set local request.jwt.claims = '{"sub":"a2000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;

select lives_ok($$insert into public.cliente (escritorio_id, cnpj, razao_social, origem) values ('ea000000-0000-4000-8000-000000000001', '91000005000170', 'Novo', 'manual')$$, 'analista cria cliente');
select is(testes.afetadas($$update public.cliente set razao_social = 'Editado' where id = 'ca000000-0000-4000-8000-000000000001'$$), 1, 'analista edita cliente');
select is(testes.afetadas($$update public.cliente set situacao = 'arquivado' where id = 'ca000000-0000-4000-8000-000000000002'$$), 1, 'analista arquiva cliente');
select is(testes.afetadas($$delete from public.cliente where id = 'ca000000-0000-4000-8000-000000000002'$$), 0, 'analista não exclui cliente (só o dono)');
select lives_ok($$insert into public.contato_cliente (escritorio_id, cliente_id, nome) values ('ea000000-0000-4000-8000-000000000001', 'ca000000-0000-4000-8000-000000000001', 'Novo')$$, 'analista cria contato');
select is(testes.afetadas($$update public.contato_cliente set nome = 'Editado' where id = 'da000000-0000-4000-8000-000000000001'$$), 1, 'analista edita contato');
select is(testes.afetadas($$delete from public.contato_cliente where id = 'da000000-0000-4000-8000-000000000002'$$), 1, 'analista apaga contato');
select is(testes.afetadas($$update public.escritorio set nome = 'x'$$), 0, 'analista não altera o escritório');
select is(testes.afetadas($$update public.membro set papel = 'dono' where usuario_id = 'a2000000-0000-4000-8000-000000000001'$$), 0, 'analista não se promove a dono');
select is(testes.afetadas($$update public.membro set papel = 'leitura' where usuario_id = 'a3000000-0000-4000-8000-000000000001'$$), 0, 'analista não muda o papel de ninguém');
select is(testes.afetadas($$delete from public.membro where usuario_id = 'a3000000-0000-4000-8000-000000000001'$$), 0, 'analista não remove ninguém da equipe');
select throws_ok($$insert into public.convite (escritorio_id, email, papel, token_hash, expira_em, criado_por) values ('ea000000-0000-4000-8000-000000000001', 'x@teste.local', 'leitura', 'h', now() + interval '7 days', 'a2000000-0000-4000-8000-000000000001')$$, '42501', null, 'analista não convida');
select is((select count(*)::int from public.convite), 0, 'analista não vê convites');
select is(testes.afetadas($$update public.convite set cancelado_em = now()$$), 0, 'analista não cancela convite');
select throws_ok($$insert into public.aceite_termos (escritorio_id, usuario_id, documento, versao) values ('ea000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'dpa', '2')$$, '42501', null, 'analista não aceita termos pelo escritório');
select is((select count(*)::int from public.evento_auditoria), 0, 'analista não vê a trilha');

-- ---------- dono: faz tudo, menos o que ninguém faz ----------
reset role;
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;

select is(testes.afetadas($$update public.escritorio set nome = 'Escritorio A2', cor_marca = '#112233'$$), 1, 'dono altera o escritório');
select throws_ok($$update public.escritorio set cnpj = '91000002000136'$$, '42501', null, 'nem o dono troca o CNPJ do escritório');
select lives_ok($$insert into public.convite (escritorio_id, email, papel, token_hash, expira_em, criado_por) values ('ea000000-0000-4000-8000-000000000001', 'x@teste.local', 'leitura', 'h2', now() + interval '7 days', 'a1000000-0000-4000-8000-000000000001')$$, 'dono convida');
select throws_ok($$insert into public.convite (escritorio_id, email, papel, token_hash, expira_em, criado_por) values ('ea000000-0000-4000-8000-000000000001', 'y@teste.local', 'leitura', 'h3', now() + interval '7 days', 'a2000000-0000-4000-8000-000000000001')$$, '42501', null, 'dono não convida em nome de outra pessoa');
select throws_ok($$select token_hash from public.convite$$, '42501', null, 'o hash do token nunca volta, nem para o dono');
select is((select count(*)::int from public.convite), 2, 'dono vê os convites');
select is(testes.afetadas($$update public.convite set cancelado_em = now() where id = '1a000000-0000-4000-8000-000000000001'$$), 1, 'dono cancela convite');
select is(testes.afetadas($$update public.membro set papel = 'leitura' where usuario_id = 'a2000000-0000-4000-8000-000000000001'$$), 1, 'dono muda o papel de alguém');
select is(testes.afetadas($$delete from public.membro where usuario_id = 'a3000000-0000-4000-8000-000000000001'$$), 1, 'dono remove alguém');
select is(testes.afetadas($$delete from public.cliente where id = 'ca000000-0000-4000-8000-000000000002'$$), 1, 'dono exclui cliente');
select lives_ok($$insert into public.aceite_termos (escritorio_id, usuario_id, documento, versao) values ('ea000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'dpa', '2')$$, 'dono aceita termos');
select throws_ok($$insert into public.aceite_termos (escritorio_id, usuario_id, documento, versao) values ('ea000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'dpa', '2')$$, '42501', null, 'dono não aceita termos em nome de outra pessoa');
select cmp_ok((select count(*)::int from public.evento_auditoria), '>', 0, 'dono lê a trilha');
select throws_ok($$update public.cliente set origem = 'xml'$$, '42501', null, 'a origem do cliente não muda depois de criada');

select * from finish();
rollback;
