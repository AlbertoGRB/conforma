-- Resumo da manhã (013): RLS fechada. A pessoa lê só o que é dela e nada escreve direto.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000090', 'authenticated', 'authenticated', 'ana90@teste.local', now(), '{}'),
  ('00000000-0000-0000-0000-000000000000', 'a2000000-0000-4000-8000-000000000090', 'authenticated', 'authenticated', 'beto90@teste.local', now(), '{}'),
  ('00000000-0000-0000-0000-000000000000', 'a3000000-0000-4000-8000-000000000090', 'authenticated', 'authenticated', 'outra90@teste.local', now(), '{}');
insert into public.escritorio (id, cnpj, nome) values
  ('ea000000-0000-4000-8000-000000000090', '91900008000160', 'Escritorio A'),
  ('eb000000-0000-4000-8000-000000000090', '91900009000104', 'Escritorio B');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000090', 'a1000000-0000-4000-8000-000000000090', 'analista', 'Ana'),
  ('ea000000-0000-4000-8000-000000000090', 'a2000000-0000-4000-8000-000000000090', 'dono', 'Beto'),
  ('eb000000-0000-4000-8000-000000000090', 'a3000000-0000-4000-8000-000000000090', 'dono', 'Outra');
insert into public.preferencia_resumo (escritorio_id, usuario_id, email_ligado, whatsapp_telefone, whatsapp_aceite_em) values
  ('ea000000-0000-4000-8000-000000000090', 'a1000000-0000-4000-8000-000000000090', true, '+5511900000090', now()),
  ('ea000000-0000-4000-8000-000000000090', 'a2000000-0000-4000-8000-000000000090', false, null, null),
  ('eb000000-0000-4000-8000-000000000090', 'a3000000-0000-4000-8000-000000000090', true, null, null);
insert into public.resumo_da_manha (escritorio_id, usuario_id, dia, texto, origem_texto) values
  ('ea000000-0000-4000-8000-000000000090', 'a1000000-0000-4000-8000-000000000090', '2026-12-03', 'Texto da Ana', 'ia'),
  ('ea000000-0000-4000-8000-000000000090', 'a2000000-0000-4000-8000-000000000090', '2026-12-03', 'Texto do Beto', 'reserva');
insert into public.resumo_descadastro (token_hash, escritorio_id, usuario_id, expira_em) values
  (repeat('a', 64), 'ea000000-0000-4000-8000-000000000090', 'a1000000-0000-4000-8000-000000000090', now() + interval '1 day');

select is((select count(*)::int from pg_tables where schemaname = 'public' and tablename in ('preferencia_resumo', 'resumo_da_manha', 'resumo_descadastro', 'resumo_codigo_whatsapp') and rowsecurity), 4, 'as quatro tabelas têm RLS');

set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000090","role":"authenticated"}';
set local role authenticated;

select is((select count(*)::int from public.preferencia_resumo), 1, 'a Ana lê só a própria preferência');
select is((select whatsapp_telefone from public.preferencia_resumo), '+5511900000090', 'com o número dela');
select is((select count(*)::int from public.resumo_da_manha), 1, 'e só o próprio resumo');
select is((select texto from public.resumo_da_manha), 'Texto da Ana', 'com o texto dela');
select throws_ok($$select mensagem_id from public.resumo_da_manha$$, '42501', null, 'a ligação com a mensagem fica só com o servidor');
select throws_ok($$select * from public.resumo_descadastro$$, '42501', null, 'o token de descadastro não é legível pela pessoa');
select throws_ok($$select * from public.resumo_codigo_whatsapp$$, '42501', null, 'nem o código de confirmação do número');
select throws_ok($$insert into public.preferencia_resumo (escritorio_id, usuario_id) values ('ea000000-0000-4000-8000-000000000090', 'a1000000-0000-4000-8000-000000000090')$$, '42501', null, 'não grava preferência direto');
select throws_ok($$update public.preferencia_resumo set email_ligado = false$$, '42501', null, 'não altera preferência direto');
select throws_ok($$delete from public.preferencia_resumo$$, '42501', null, 'não apaga preferência direto');
select throws_ok($$insert into public.resumo_da_manha (escritorio_id, usuario_id, dia, origem_texto) values ('ea000000-0000-4000-8000-000000000090', 'a1000000-0000-4000-8000-000000000090', '2026-12-04', 'ia')$$, '42501', null, 'não grava resumo direto');
select throws_ok($$select public.destinatarios_do_resumo(current_date)$$, '42501', null, 'a lista de destinatários é do worker');
select throws_ok($$select public.descadastrar_do_resumo(repeat('a', 64))$$, '42501', null, 'descadastrar é só pelo servidor, que confere o token');
reset role;

-- Dono do mesmo escritório não lê a preferência nem o texto da Ana
set local request.jwt.claims = '{"sub":"a2000000-0000-4000-8000-000000000090","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.preferencia_resumo where usuario_id = 'a1000000-0000-4000-8000-000000000090'), 0, 'nem o dono lê a preferência de outra pessoa');
select is((select count(*)::int from public.resumo_da_manha where usuario_id = 'a1000000-0000-4000-8000-000000000090'), 0, 'nem o texto do resumo dela');
reset role;

-- Anônimo não lê nada
set local role anon;
select throws_ok($$select * from public.preferencia_resumo$$, '42501', null, 'anônimo não lê preferência');
select throws_ok($$select * from public.resumo_da_manha$$, '42501', null, 'nem resumo');
select throws_ok($$select public.resumo_de_hoje('ea000000-0000-4000-8000-000000000090')$$, '42501', null, 'nem monta o resumo');
reset role;

-- Sair do escritório leva o número e o resumo junto
delete from public.membro where escritorio_id = 'ea000000-0000-4000-8000-000000000090' and usuario_id = 'a1000000-0000-4000-8000-000000000090';
select is((select count(*)::int from public.preferencia_resumo where usuario_id = 'a1000000-0000-4000-8000-000000000090'), 0, 'o número sai do banco quando a pessoa deixa o escritório');
select is((select count(*)::int from public.resumo_da_manha where usuario_id = 'a1000000-0000-4000-8000-000000000090'), 0, 'e o texto do resumo some');
select is((select count(*)::int from public.resumo_descadastro where usuario_id = 'a1000000-0000-4000-8000-000000000090'), 0, 'e o token pendente');

select * from finish();
rollback;
