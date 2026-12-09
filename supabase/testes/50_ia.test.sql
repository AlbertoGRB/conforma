-- 017 · IA redatora: isolamento, quem muda a configuração, upsert do uso e teto mensal atômico.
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
  ('ea000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'analista', 'Analista A'),
  ('eb000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', 'dono', 'Dono B');

insert into public.config_ia (escritorio_id, ligada, tom) values
  ('ea000000-0000-4000-8000-000000000001', true, 'formal'),
  ('eb000000-0000-4000-8000-000000000001', true, 'proximo');
insert into public.uso_ia (escritorio_id, mes, chamadas) values
  ('ea000000-0000-4000-8000-000000000001', '2026-10-01', 7),
  ('eb000000-0000-4000-8000-000000000001', '2026-10-01', 9);

/* ---------- as funções são só do servidor ---------- */

select is(has_function_privilege('authenticated', 'public.reservar_texto_ia(uuid, integer)', 'execute'),
  false, 'authenticated não reserva texto de IA');
select is(has_function_privilege('authenticated', 'public.registrar_uso_ia(uuid, integer, integer, bigint, bigint)', 'execute'),
  false, 'authenticated não registra uso de IA');
select is(has_function_privilege('anon', 'public.reservar_texto_ia(uuid, integer)', 'execute'),
  false, 'anon não reserva texto de IA');
select is(has_function_privilege('service_role', 'public.reservar_texto_ia(uuid, integer)', 'execute'),
  true, 'service_role reserva texto de IA');
select is(has_function_privilege('service_role', 'public.registrar_uso_ia(uuid, integer, integer, bigint, bigint)', 'execute'),
  true, 'service_role registra uso de IA');

/* ---------- dono do A ---------- */

set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;

select is((select count(*)::int from public.config_ia), 1, 'dono do A vê só a configuração do A');
select is((select tom from public.config_ia), 'formal', 'e é a do A');
select is((select count(*)::int from public.uso_ia), 1, 'dono do A vê só o uso do A');

update public.config_ia set ligada = false, tom = 'proximo'
  where escritorio_id = 'ea000000-0000-4000-8000-000000000001';
select is((select ligada from public.config_ia), false, 'o dono desliga a IA');
select is((select tom from public.config_ia), 'proximo', 'e muda o tom');

update public.config_ia set ligada = false where escritorio_id = 'eb000000-0000-4000-8000-000000000001';
select throws_ok(
  $$insert into public.config_ia (escritorio_id) values ('eb000000-0000-4000-8000-000000000001')$$,
  '42501', null, 'o dono do A não cria configuração para o B');
select throws_ok(
  $$update public.config_ia set atualizada_em = '2020-01-01' where escritorio_id = 'ea000000-0000-4000-8000-000000000001'$$,
  '42501', null, 'ninguém escreve a hora da mudança');
select throws_ok(
  $$update public.uso_ia set chamadas = 0 where escritorio_id = 'ea000000-0000-4000-8000-000000000001'$$,
  '42501', null, 'ninguém altera o uso pela API');
select throws_ok(
  $$select public.reservar_texto_ia('ea000000-0000-4000-8000-000000000001', 10)$$,
  '42501', null, 'o dono não chama a reserva direto');

/* ---------- analista: lê, não muda ---------- */

reset role;
set local request.jwt.claims = '{"sub":"a2000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;

select is((select count(*)::int from public.config_ia), 1, 'analista do A lê a configuração');
update public.config_ia set ligada = true;
select throws_ok(
  $$insert into public.config_ia (escritorio_id) values ('ea000000-0000-4000-8000-000000000001')$$,
  '42501', null, 'analista não cria configuração');

reset role;
select is((select ligada from public.config_ia where escritorio_id = 'eb000000-0000-4000-8000-000000000001'), true,
  'o dono do A não alterou a configuração do B');
select is((select ligada from public.config_ia where escritorio_id = 'ea000000-0000-4000-8000-000000000001'), false,
  'o analista não religou a IA do A');

/* ---------- dono do B não vê o A ---------- */

set local request.jwt.claims = '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.config_ia where escritorio_id = 'ea000000-0000-4000-8000-000000000001'), 0,
  'o B não vê a configuração do A');
select is((select count(*)::int from public.uso_ia where escritorio_id = 'ea000000-0000-4000-8000-000000000001'), 0,
  'o B não vê o uso do A');

reset role;
set local role anon;
select throws_ok($$select * from public.config_ia$$, '42501', null, 'anon não lê a configuração');
select throws_ok($$select * from public.uso_ia$$, '42501', null, 'anon não lê o uso');

/* ---------- carimbo da hora ---------- */

reset role;
update public.config_ia set atualizada_em = '2020-01-01'
  where escritorio_id = 'eb000000-0000-4000-8000-000000000001';
select ok((select atualizada_em > now() - interval '1 minute' from public.config_ia
  where escritorio_id = 'eb000000-0000-4000-8000-000000000001'),
  'o banco carimba a hora da mudança');

/* ---------- reserva com teto e uso (service_role) ---------- */

set local role service_role;

select is(public.reservar_texto_ia('ea000000-0000-4000-8000-000000000001', 3), true, 'primeira reserva do mês cabe');
select is(public.reservar_texto_ia('ea000000-0000-4000-8000-000000000001', 3), true, 'a segunda cabe');
select is(public.reservar_texto_ia('ea000000-0000-4000-8000-000000000001', 3), true, 'a terceira cabe');
select is(public.reservar_texto_ia('ea000000-0000-4000-8000-000000000001', 3), false, 'a quarta passa do teto de 3');
select is(
  (select chamadas from public.uso_ia where escritorio_id = 'ea000000-0000-4000-8000-000000000001' and mes = privado.mes_do_uso()),
  3, 'o contador para no teto');
select is(public.reservar_texto_ia('eb000000-0000-4000-8000-000000000001', 3), true,
  'o teto é por escritório: o B ainda reserva');
select is(public.reservar_texto_ia('eb000000-0000-4000-8000-000000000001', 0), false, 'teto zero nunca reserva');
select throws_ok($$select public.reservar_texto_ia(null, 3)$$, '22023', 'ia_parametros_invalidos', 'escritório nulo é recusado');

select is(
  (select count(*)::int from public.uso_ia where escritorio_id = 'ea000000-0000-4000-8000-000000000001'),
  2, 'o mês anterior continua de lado: um registro por mês');
select is(
  (select chamadas from public.uso_ia where escritorio_id = 'ea000000-0000-4000-8000-000000000001' and mes = '2026-10-01'),
  7, 'e não é tocado');

select lives_ok(
  $$select public.registrar_uso_ia('ea000000-0000-4000-8000-000000000001', 0, 1, 120, 80)$$,
  'registra o uso do mês');
select lives_ok(
  $$select public.registrar_uso_ia('ea000000-0000-4000-8000-000000000001', 0, 2, 30, 20)$$,
  'registra de novo (upsert soma)');
select is(
  (select reservas || '/' || tokens_entrada || '/' || tokens_saida from public.uso_ia
    where escritorio_id = 'ea000000-0000-4000-8000-000000000001' and mes = privado.mes_do_uso()),
  '3/150/100', 'o upsert soma reservas e tokens');
select lives_ok(
  $$select public.registrar_uso_ia('eb000000-0000-4000-8000-000000000001', 4, 0, 10, 5)$$,
  'o registro cria a linha do mês quando ela ainda não existe');
select throws_ok($$select public.registrar_uso_ia('ea000000-0000-4000-8000-000000000001', -1, 0, 0, 0)$$,
  '22023', 'ia_parametros_invalidos', 'valor negativo é recusado');

select * from finish();
rollback;
