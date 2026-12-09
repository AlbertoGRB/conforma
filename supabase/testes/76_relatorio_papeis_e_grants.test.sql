-- Relatório (007), tabela: papéis e GRANT por coluna.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000076', 'authenticated', 'authenticated', 'dono-a76@teste.local', now(), '{"nome":"Dono A"}'),
  ('00000000-0000-0000-0000-000000000000', 'a2000000-0000-4000-8000-000000000076', 'authenticated', 'authenticated', 'analista-a76@teste.local', now(), '{"nome":"Analista A"}'),
  ('00000000-0000-0000-0000-000000000000', 'a3000000-0000-4000-8000-000000000076', 'authenticated', 'authenticated', 'leitura-a76@teste.local', now(), '{"nome":"Leitura A"}'),
  ('00000000-0000-0000-0000-000000000000', 'b1000000-0000-4000-8000-000000000076', 'authenticated', 'authenticated', 'dono-b76@teste.local', now(), '{"nome":"Dono B"}');
insert into public.escritorio (id, cnpj, nome) values
  ('ea000000-0000-4000-8000-000000000076', '91000001000191', 'Escritorio A'),
  ('eb000000-0000-4000-8000-000000000076', '91000002000136', 'Escritorio B');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000076', 'a1000000-0000-4000-8000-000000000076', 'dono', 'Dono A'),
  ('ea000000-0000-4000-8000-000000000076', 'a2000000-0000-4000-8000-000000000076', 'analista', 'Analista A'),
  ('ea000000-0000-4000-8000-000000000076', 'a3000000-0000-4000-8000-000000000076', 'leitura', 'Leitura A'),
  ('eb000000-0000-4000-8000-000000000076', 'b1000000-0000-4000-8000-000000000076', 'dono', 'Dono B');
insert into public.cliente (id, escritorio_id, cnpj, razao_social, origem) values
  ('ca000000-0000-4000-8000-000000000076', 'ea000000-0000-4000-8000-000000000076', '91000003000180', 'Cliente A', 'manual'),
  ('cb000000-0000-4000-8000-000000000076', 'eb000000-0000-4000-8000-000000000076', '91000004000125', 'Cliente B', 'manual');
insert into public.relatorio (id, escritorio_id, cliente_id, competencia, linguagem, secoes, dados, versao_regras, versao_modelo, criado_por) values
  ('11000000-0000-4000-8000-000000000076', 'ea000000-0000-4000-8000-000000000076', 'ca000000-0000-4000-8000-000000000076', '2026-11-01', 'dono', array['resumo'], '{"x":1}', '1.0.0', 1, 'a1000000-0000-4000-8000-000000000076'),
  ('12000000-0000-4000-8000-000000000076', 'eb000000-0000-4000-8000-000000000076', 'cb000000-0000-4000-8000-000000000076', '2026-11-01', 'dono', array['resumo'], '{"x":2}', '1.0.0', 1, 'b1000000-0000-4000-8000-000000000076');

select is((select relrowsecurity from pg_class where oid = 'public.relatorio'::regclass), true, 'relatorio tem RLS ligada');
select is((select count(*)::int from pg_policy where polrelid = 'public.relatorio'::regclass and polcmd <> 'r'), 0, 'só existe política de select');
select is((select count(*)::int from pg_policy where polrelid = 'public.relatorio'::regclass), 1, 'uma política só');
select is(has_any_column_privilege('authenticated', 'public.relatorio', 'insert, update'), false, 'authenticated não escreve');
select is(has_table_privilege('authenticated', 'public.relatorio', 'delete, truncate'), false, 'authenticated não apaga');
select is(has_any_column_privilege('anon', 'public.relatorio', 'select, insert, update'), false, 'anon não alcança');
select is(has_column_privilege('authenticated', 'public.relatorio', 'dados', 'select'), false, 'dados fica fora do select');
select is(has_column_privilege('authenticated', 'public.relatorio', 'situacao', 'select'), true, 'situacao sai no select');
select is(has_table_privilege('service_role', 'public.relatorio', 'update'), true, 'service_role atualiza (pelas funções)');

set local request.jwt.claims = '{"sub":"a2000000-0000-4000-8000-000000000076","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.relatorio), 1, 'analista lê o relatório');
select throws_ok($$update public.relatorio set recado = 'x'$$, '42501', null, 'analista não escreve direto');
reset role;

set local request.jwt.claims = '{"sub":"a3000000-0000-4000-8000-000000000076","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.relatorio), 0, 'leitura não vê relatório');
select throws_ok($$insert into public.relatorio (escritorio_id, cliente_id, competencia, linguagem, secoes, dados, versao_regras, versao_modelo, criado_por) values ('ea000000-0000-4000-8000-000000000076', 'ca000000-0000-4000-8000-000000000076', '2026-08-01', 'dono', array['resumo'], '{}', '1', 1, 'a3000000-0000-4000-8000-000000000076')$$, '42501', null, 'leitura não escreve');
reset role;

-- Forma
select throws_ok($$insert into public.relatorio (escritorio_id, cliente_id, competencia, linguagem, secoes, dados, versao_regras, versao_modelo, criado_por) values ('ea000000-0000-4000-8000-000000000076', 'ca000000-0000-4000-8000-000000000076', '2026-07-01', 'dono', array['pendencias'], '{}', '1', 1, 'a1000000-0000-4000-8000-000000000076')$$, '23514', null, 'o resumo é obrigatório');
select throws_ok($$insert into public.relatorio (escritorio_id, cliente_id, competencia, linguagem, secoes, dados, versao_regras, versao_modelo, criado_por) values ('ea000000-0000-4000-8000-000000000076', 'ca000000-0000-4000-8000-000000000076', '2026-07-01', 'dono', array['resumo', 'chave'], '{}', '1', 1, 'a1000000-0000-4000-8000-000000000076')$$, '23514', null, 'seção fora da lista é recusada');
select throws_ok($$insert into public.relatorio (escritorio_id, cliente_id, competencia, linguagem, secoes, dados, versao_regras, versao_modelo, criado_por) values ('ea000000-0000-4000-8000-000000000076', 'ca000000-0000-4000-8000-000000000076', '2026-07-01', 'x', array['resumo'], '{}', '1', 1, 'a1000000-0000-4000-8000-000000000076')$$, '23514', null, 'linguagem fora da lista é recusada');
select throws_ok($$insert into public.relatorio (escritorio_id, cliente_id, competencia, linguagem, secoes, dados, recado, versao_regras, versao_modelo, criado_por) values ('ea000000-0000-4000-8000-000000000076', 'ca000000-0000-4000-8000-000000000076', '2026-07-01', 'dono', array['resumo'], '{}', repeat('a', 1201), '1', 1, 'a1000000-0000-4000-8000-000000000076')$$, '23514', null, 'recado passa de 1.200 caracteres');
select throws_ok($$insert into public.relatorio (escritorio_id, cliente_id, competencia, linguagem, secoes, dados, versao_regras, versao_modelo, criado_por) values ('ea000000-0000-4000-8000-000000000076', 'ca000000-0000-4000-8000-000000000076', '2026-07-01', 'dono', array['resumo'], '[]', '1', 1, 'a1000000-0000-4000-8000-000000000076')$$, '23514', null, 'retrato precisa ser objeto');

select * from finish();
rollback;
