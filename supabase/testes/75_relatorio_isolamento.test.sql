-- Relatório (007), tabela: isolamento entre escritórios nas quatro operações e escrita fechada.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000075', 'authenticated', 'authenticated', 'dono-a75@teste.local', now(), '{"nome":"Dono A"}'),
  ('00000000-0000-0000-0000-000000000000', 'a2000000-0000-4000-8000-000000000075', 'authenticated', 'authenticated', 'analista-a75@teste.local', now(), '{"nome":"Analista A"}'),
  ('00000000-0000-0000-0000-000000000000', 'a3000000-0000-4000-8000-000000000075', 'authenticated', 'authenticated', 'leitura-a75@teste.local', now(), '{"nome":"Leitura A"}'),
  ('00000000-0000-0000-0000-000000000000', 'b1000000-0000-4000-8000-000000000075', 'authenticated', 'authenticated', 'dono-b75@teste.local', now(), '{"nome":"Dono B"}');
insert into public.escritorio (id, cnpj, nome) values
  ('ea000000-0000-4000-8000-000000000075', '91000001000191', 'Escritorio A'),
  ('eb000000-0000-4000-8000-000000000075', '91000002000136', 'Escritorio B');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000075', 'a1000000-0000-4000-8000-000000000075', 'dono', 'Dono A'),
  ('ea000000-0000-4000-8000-000000000075', 'a2000000-0000-4000-8000-000000000075', 'analista', 'Analista A'),
  ('ea000000-0000-4000-8000-000000000075', 'a3000000-0000-4000-8000-000000000075', 'leitura', 'Leitura A'),
  ('eb000000-0000-4000-8000-000000000075', 'b1000000-0000-4000-8000-000000000075', 'dono', 'Dono B');
insert into public.cliente (id, escritorio_id, cnpj, razao_social, origem) values
  ('ca000000-0000-4000-8000-000000000075', 'ea000000-0000-4000-8000-000000000075', '91000003000180', 'Cliente A', 'manual'),
  ('cb000000-0000-4000-8000-000000000075', 'eb000000-0000-4000-8000-000000000075', '91000004000125', 'Cliente B', 'manual');
insert into public.relatorio (id, escritorio_id, cliente_id, competencia, linguagem, secoes, dados, versao_regras, versao_modelo, criado_por) values
  ('11000000-0000-4000-8000-000000000075', 'ea000000-0000-4000-8000-000000000075', 'ca000000-0000-4000-8000-000000000075', '2026-11-01', 'dono', array['resumo'], '{"x":1}', '1.0.0', 1, 'a1000000-0000-4000-8000-000000000075'),
  ('12000000-0000-4000-8000-000000000075', 'eb000000-0000-4000-8000-000000000075', 'cb000000-0000-4000-8000-000000000075', '2026-11-01', 'dono', array['resumo'], '{"x":2}', '1.0.0', 1, 'b1000000-0000-4000-8000-000000000075');

set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000075","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.relatorio), 1, 'relatorio: A vê só o seu');
select is((select count(*)::int from public.relatorio where escritorio_id = 'eb000000-0000-4000-8000-000000000075'), 0, 'relatorio: A não lê o do B');
select throws_ok($$insert into public.relatorio (escritorio_id, cliente_id, competencia, linguagem, secoes, dados, versao_regras, versao_modelo, criado_por) values ('eb000000-0000-4000-8000-000000000075', 'cb000000-0000-4000-8000-000000000075', '2026-10-01', 'dono', array['resumo'], '{}', '1', 1, 'a1000000-0000-4000-8000-000000000075')$$, '42501', null, 'relatorio: A não cria em B');
select throws_ok($$update public.relatorio set situacao = 'pronto' where id = '12000000-0000-4000-8000-000000000075'$$, '42501', null, 'relatorio: A não altera o do B');
select throws_ok($$delete from public.relatorio where id = '12000000-0000-4000-8000-000000000075'$$, '42501', null, 'relatorio: A não apaga o do B');
select throws_ok($$select dados from public.relatorio$$, '42501', null, 'relatorio: o retrato não sai pelo select direto');
reset role;

set local request.jwt.claims = '{"sub":"b1000000-0000-4000-8000-000000000075","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.relatorio where escritorio_id = 'ea000000-0000-4000-8000-000000000075'), 0, 'relatorio: B não lê o do A');
select is((select count(*)::int from public.relatorio), 1, 'relatorio: B vê só o seu');
reset role;

-- Um em aberto por cliente, competência e linguagem
select throws_ok($$insert into public.relatorio (escritorio_id, cliente_id, competencia, linguagem, secoes, dados, versao_regras, versao_modelo, criado_por) values ('ea000000-0000-4000-8000-000000000075', 'ca000000-0000-4000-8000-000000000075', '2026-11-01', 'dono', array['resumo'], '{}', '1', 1, 'a1000000-0000-4000-8000-000000000075')$$, '23505', null, 'relatorio: só um em aberto por cliente, competência e linguagem');
select lives_ok($$insert into public.relatorio (escritorio_id, cliente_id, competencia, linguagem, secoes, dados, versao_regras, versao_modelo, criado_por) values ('ea000000-0000-4000-8000-000000000075', 'ca000000-0000-4000-8000-000000000075', '2026-11-01', 'fiscal', array['resumo'], '{}', '1', 1, 'a1000000-0000-4000-8000-000000000075')$$, 'relatorio: outra linguagem entra');
select throws_ok($$insert into public.relatorio (escritorio_id, cliente_id, competencia, linguagem, secoes, dados, versao_regras, versao_modelo, criado_por) values ('ea000000-0000-4000-8000-000000000075', 'cb000000-0000-4000-8000-000000000075', '2026-09-01', 'dono', array['resumo'], '{}', '1', 1, 'a1000000-0000-4000-8000-000000000075')$$, '23503', null, 'relatorio: cliente de outro escritório é recusado pela chave composta');

select * from finish();
rollback;
