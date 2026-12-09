-- 008: cabe_no_plano e uso_do_plano, os limites que as rotas e o cadastro automático da 003 usam.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'dono-a@teste.local', now(), '{}'),
  ('00000000-0000-0000-0000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'analista-a@teste.local', now(), '{}'),
  ('00000000-0000-0000-0000-000000000000', 'b1000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'dono-b@teste.local', now(), '{}');
insert into public.escritorio (id, cnpj, nome) values
  ('ea000000-0000-4000-8000-000000000001', '91000001000191', 'Escritorio A'),
  ('eb000000-0000-4000-8000-000000000001', '91000002000136', 'Escritorio B');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'dono', 'Dono A'),
  ('eb000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', 'dono', 'Dono B');

-- limites pequenos para provar a borda sem criar 60 clientes (a transação desfaz)
update public.plano set limite_cnpjs = 2, limite_pessoas = 2 where codigo = 'escritorio';

select is((select cnpjs from privado.uso_do_escritorio('ea000000-0000-4000-8000-000000000001')), 0, 'sem cliente: 0 CNPJs');
select is((select pessoas from privado.uso_do_escritorio('ea000000-0000-4000-8000-000000000001')), 1, 'só o dono: 1 pessoa');
select is(privado.cabe_no_plano('ea000000-0000-4000-8000-000000000001', 'cnpj'), true, '0 de 2: cabe CNPJ');

insert into public.cliente (escritorio_id, cnpj, razao_social, origem) values
  ('ea000000-0000-4000-8000-000000000001', '11222333000181', 'Cliente Um', 'manual');
select is(privado.cabe_no_plano('ea000000-0000-4000-8000-000000000001', 'cnpj'), true, '1 de 2: cabe mais um CNPJ');

insert into public.cliente (escritorio_id, cnpj, razao_social, origem) values
  ('ea000000-0000-4000-8000-000000000001', '11444777000161', 'Cliente Dois', 'manual');
select is(privado.cabe_no_plano('ea000000-0000-4000-8000-000000000001', 'cnpj'), false, '2 de 2: não cabe');

update public.cliente set situacao = 'pausado' where cnpj = '11444777000161';
select is(privado.cabe_no_plano('ea000000-0000-4000-8000-000000000001', 'cnpj'), true, 'cliente pausado não conta');
update public.cliente set situacao = 'arquivado' where cnpj = '11444777000161';
select is((select cnpjs from privado.uso_do_escritorio('ea000000-0000-4000-8000-000000000001')), 1, 'cliente arquivado não conta');

-- pessoas: membro e convite aberto contam; cancelado e vencido não
select is(privado.cabe_no_plano('ea000000-0000-4000-8000-000000000001', 'pessoa'), true, '1 de 2: cabe mais uma pessoa');
insert into public.convite (escritorio_id, email, papel, token_hash, expira_em) values
  ('ea000000-0000-4000-8000-000000000001', 'novo@teste.local', 'analista', 'hash-aberto', now() + interval '3 days');
select is(privado.cabe_no_plano('ea000000-0000-4000-8000-000000000001', 'pessoa'), false, 'o convite aberto ocupa a vaga');
update public.convite set cancelado_em = now();
select is(privado.cabe_no_plano('ea000000-0000-4000-8000-000000000001', 'pessoa'), true, 'convite cancelado devolve a vaga');
update public.convite set cancelado_em = null, expira_em = now() - interval '1 day';
select is(privado.cabe_no_plano('ea000000-0000-4000-8000-000000000001', 'pessoa'), true, 'convite vencido devolve a vaga');

-- um escritório não gasta o limite do outro
select is(privado.cabe_no_plano('eb000000-0000-4000-8000-000000000001', 'cnpj'), true, 'o outro escritório tem o próprio limite');

-- plano sem limite de pessoas
update public.assinatura set plano = 'carteira' where escritorio_id = 'ea000000-0000-4000-8000-000000000001';
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'analista', 'Analista A');
select is(privado.cabe_no_plano('ea000000-0000-4000-8000-000000000001', 'pessoa'), true, 'Carteira não limita pessoas');

select throws_ok($$select privado.cabe_no_plano('ea000000-0000-4000-8000-000000000001', 'cliente')$$, '22023', 'o_que_invalido',
  'o_que só aceita cnpj ou pessoa');
select is(privado.cabe_no_plano('ea000000-0000-4000-8000-0000000000ff', 'cnpj'), false, 'sem assinatura não cabe nada');

-- pelo RPC público
set local request.jwt.claims = '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select is(public.cabe_no_plano('eb000000-0000-4000-8000-000000000001', 'cnpj'), true, 'dono chama sobre o próprio escritório');
select is((select cnpjs from public.uso_do_plano('eb000000-0000-4000-8000-000000000001')), 0, 'uso_do_plano do próprio escritório');
select throws_ok($$select public.cabe_no_plano('ea000000-0000-4000-8000-000000000001', 'cnpj')$$, '42501', null,
  'não consulta o limite de outro escritório');
select throws_ok($$select * from public.uso_do_plano('ea000000-0000-4000-8000-000000000001')$$, '42501', null,
  'nem o uso de outro escritório');
select throws_ok($$select privado.cabe_no_plano('eb000000-0000-4000-8000-000000000001', 'cnpj')$$, '42501', null,
  'a função de privado não é chamável por authenticated');

reset role;
set local role anon;
select throws_ok($$select public.cabe_no_plano('eb000000-0000-4000-8000-000000000001', 'cnpj')$$, '42501', null, 'anon não executa');

-- o servidor consulta qualquer escritório (cadastro automático da 003)
reset role;
set local request.jwt.claims = '{"role":"service_role"}';
set local role service_role;
select is(public.cabe_no_plano('ea000000-0000-4000-8000-000000000001', 'cnpj'), true, 'service_role consulta qualquer escritório');
select is(privado.cabe_no_plano('ea000000-0000-4000-8000-000000000001', 'cnpj'), true, 'e chama a função de privado');

reset role;
select is(
  array(select p.proname::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('cabe_no_plano', 'uso_do_plano', 'situacao_da_conta')
      and obj_description(p.oid, 'pg_proc') like 'rpc: %' order by 1),
  array['cabe_no_plano', 'situacao_da_conta', 'uso_do_plano'],
  'as três funções públicas estão marcadas como rpc');

select * from finish();
rollback;
