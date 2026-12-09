-- 008: escritório novo entra em teste de 14 dias; GRANT, RLS e papéis das tabelas de plano e cobrança.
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
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'dono-a@teste.local', now(), '{}'),
  ('00000000-0000-0000-0000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'analista-a@teste.local', now(), '{}'),
  ('00000000-0000-0000-0000-000000000000', 'a3000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'leitura-a@teste.local', now(), '{}'),
  ('00000000-0000-0000-0000-000000000000', 'b1000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'dono-b@teste.local', now(), '{}');

-- criar_escritorio é o caminho real: o gatilho tem de abrir o teste sem ele saber
create temporary table criados (letra text, id uuid);
grant all on criados to authenticated, service_role;
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
insert into criados select 'a', public.criar_escritorio('91000001000191', 'Escritorio A', 'Dono A');
reset role;
set local request.jwt.claims = '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
insert into criados select 'b', public.criar_escritorio('91000002000136', 'Escritorio B', 'Dono B');
reset role;

insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ((select id from criados where letra = 'a'), 'a2000000-0000-4000-8000-000000000001', 'analista', 'Analista A'),
  ((select id from criados where letra = 'a'), 'a3000000-0000-4000-8000-000000000001', 'leitura', 'Leitura A');

select is((select count(*)::int from public.assinatura where escritorio_id in (select id from criados)), 2,
  'cada escritório criado ganha uma assinatura');
select is((select situacao::text from public.assinatura where escritorio_id = (select id from criados where letra = 'a')),
  'teste', 'a assinatura nasce em teste');
select is((select plano from public.assinatura where escritorio_id = (select id from criados where letra = 'a')),
  'escritorio', 'com os limites do plano Escritório');
select ok((select teste_ate between now() + interval '13 days 23 hours' and now() + interval '14 days 1 hour'
  from public.assinatura where escritorio_id = (select id from criados where letra = 'a')),
  'o teste dura 14 dias');
select is((select asaas_assinatura_id from public.assinatura where escritorio_id = (select id from criados where letra = 'a')),
  null, 'sem assinatura no Asaas ainda');

-- cobrança e evento de fixture, como o servidor grava
insert into public.cobranca (escritorio_id, asaas_id, valor_centavos, vencimento, situacao, link_fatura)
  select id, 'pay_teste_' || letra, 9900, current_date + 5, 'pendente', 'https://sandbox.asaas.com/i/' || letra
  from criados;
insert into public.evento_asaas (id, tipo, objeto_id) values ('evt_pgtap_1', 'PAYMENT_RECEIVED', 'pay_teste_a');

-- Dono lê plano, assinatura e cobrança do próprio escritório
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.plano), 3, 'dono vê os três planos');
select is((select count(*)::int from public.assinatura), 1, 'dono vê só a própria assinatura');
select is((select count(*)::int from public.cobranca), 1, 'dono vê só as próprias cobranças');
select is((select count(*)::int from public.cobranca where escritorio_id = (select id from criados where letra = 'b')), 0,
  'dono não vê cobrança do outro escritório');
select throws_ok($$select asaas_assinatura_id from public.assinatura$$, '42501', null,
  'o id da assinatura no Asaas não é legível pela pessoa');
select throws_ok($$select asaas_id from public.cobranca$$, '42501', null,
  'o id da cobrança no Asaas não é legível pela pessoa');
select throws_ok($$select * from public.evento_asaas$$, '42501', null, 'evento_asaas não tem GRANT para authenticated');
select throws_ok($$update public.assinatura set situacao = 'ativa'$$, '42501', null,
  'dono não muda a própria situação');
select throws_ok($$update public.plano set preco_centavos = 1$$, '42501', null, 'dono não mexe em preço');
select throws_ok($$insert into public.cobranca (escritorio_id, asaas_id, valor_centavos, vencimento, situacao, link_fatura)
  values ((select escritorio_id from public.assinatura), 'pay_x', 1, current_date, 'paga', 'https://x')$$, '42501', null,
  'dono não cria cobrança');

-- Analista vê plano e uso, não vê fatura
reset role;
set local request.jwt.claims = '{"sub":"a2000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.assinatura), 1, 'analista vê a assinatura');
select is((select count(*)::int from public.plano), 3, 'analista vê os planos');
select is((select count(*)::int from public.cobranca), 0, 'analista não vê faturas');

reset role;
set local request.jwt.claims = '{"sub":"a3000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.cobranca), 0, 'leitura não vê faturas');
select is((select count(*)::int from public.assinatura), 1, 'leitura vê a assinatura');

-- Outro escritório não enxerga o primeiro
reset role;
set local request.jwt.claims = '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.assinatura where escritorio_id = (select id from criados where letra = 'a')), 0,
  'outro escritório não vê a assinatura de A');
select is((select count(*)::int from public.cobranca where escritorio_id = (select id from criados where letra = 'a')), 0,
  'outro escritório não vê a cobrança de A');

-- anon não alcança nada
reset role;
set local role anon;
select throws_ok($$select * from public.plano$$, '42501', null, 'anon não lê plano');
select throws_ok($$select * from public.assinatura$$, '42501', null, 'anon não lê assinatura');
select throws_ok($$select * from public.cobranca$$, '42501', null, 'anon não lê cobranca');

-- O servidor (service_role) escreve nas tabelas
reset role;
set local request.jwt.claims = '{"role":"service_role"}';
set local role service_role;
select is(testes.afetadas($$update public.assinatura set situacao = 'ativa' where escritorio_id = (select id from criados where letra = 'a')$$), 1,
  'service_role muda a situação');
select is(testes.afetadas($$insert into public.evento_asaas (id, tipo, objeto_id) values ('evt_pgtap_2', 'PAYMENT_CREATED', 'pay_teste_b')$$), 1,
  'service_role grava evento');
select throws_ok($$insert into public.evento_asaas (id, tipo) values ('evt_pgtap_2', 'PAYMENT_CREATED')$$, '23505', null,
  'o mesmo id de evento não entra duas vezes');

select * from finish();
rollback;
