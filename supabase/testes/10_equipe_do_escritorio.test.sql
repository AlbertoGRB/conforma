-- equipe_do_escritorio: devolve só a equipe de quem chama; anon e quem não tem escritório não recebem nada.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'dono-a@teste.local', now(), '{}'),
  ('00000000-0000-0000-0000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'analista-a@teste.local', now(), '{}'),
  ('00000000-0000-0000-0000-000000000000', 'b1000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'dono-b@teste.local', now(), '{}'),
  ('00000000-0000-0000-0000-000000000000', 'f1000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'forasteiro@teste.local', now(), '{}');
insert into public.escritorio (id, cnpj, nome) values
  ('ea000000-0000-4000-8000-000000000001', '91000001000191', 'Escritorio A'),
  ('eb000000-0000-4000-8000-000000000001', '91000002000136', 'Escritorio B');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'dono', 'Dono A'),
  ('ea000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'analista', 'Analista A'),
  ('eb000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', 'dono', 'Dono B');

set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.equipe_do_escritorio()), 2, 'A recebe só as 2 pessoas da própria equipe');
select is((select count(*)::int from public.equipe_do_escritorio() where usuario_id = 'b1000000-0000-4000-8000-000000000001'), 0, 'A não vê ninguém do B');
select is((select email from public.equipe_do_escritorio() where usuario_id = 'a2000000-0000-4000-8000-000000000001'), 'analista-a@teste.local', 'devolve o e-mail da equipe');
select is((select nome from public.equipe_do_escritorio() where usuario_id = 'a2000000-0000-4000-8000-000000000001'), 'Analista A', 'e o nome de exibição');

reset role;
set local request.jwt.claims = '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.equipe_do_escritorio() where usuario_id in ('a1000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001')), 0, 'B não vê ninguém do A');

reset role;
set local request.jwt.claims = '{"sub":"f1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.equipe_do_escritorio()), 0, 'quem não tem escritório recebe zero linhas');

reset role;
set local request.jwt.claims = '{"role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.equipe_do_escritorio()), 0, 'sessão sem usuário recebe zero linhas');

reset role;
set local role anon;
select throws_ok($$select * from public.equipe_do_escritorio()$$, '42501', null, 'anon não executa');

select * from finish();
rollback;
