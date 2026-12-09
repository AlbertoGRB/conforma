-- Relatório (007): retenção de 12 meses, 7 dias e 10 minutos.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000079', 'authenticated', 'authenticated', 'dono-a79@teste.local', now(), '{"nome":"Dono A"}'),
  ('00000000-0000-0000-0000-000000000000', 'a2000000-0000-4000-8000-000000000079', 'authenticated', 'authenticated', 'analista-a79@teste.local', now(), '{"nome":"Analista A"}'),
  ('00000000-0000-0000-0000-000000000000', 'a3000000-0000-4000-8000-000000000079', 'authenticated', 'authenticated', 'leitura-a79@teste.local', now(), '{"nome":"Leitura A"}'),
  ('00000000-0000-0000-0000-000000000000', 'b1000000-0000-4000-8000-000000000079', 'authenticated', 'authenticated', 'dono-b79@teste.local', now(), '{"nome":"Dono B"}');
insert into public.escritorio (id, cnpj, nome) values
  ('ea000000-0000-4000-8000-000000000079', '91000001000191', 'Escritorio A'),
  ('eb000000-0000-4000-8000-000000000079', '91000002000136', 'Escritorio B');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000079', 'a1000000-0000-4000-8000-000000000079', 'dono', 'Dono A'),
  ('ea000000-0000-4000-8000-000000000079', 'a2000000-0000-4000-8000-000000000079', 'analista', 'Analista A'),
  ('ea000000-0000-4000-8000-000000000079', 'a3000000-0000-4000-8000-000000000079', 'leitura', 'Leitura A'),
  ('eb000000-0000-4000-8000-000000000079', 'b1000000-0000-4000-8000-000000000079', 'dono', 'Dono B');
insert into public.cliente (id, escritorio_id, cnpj, razao_social, origem) values
  ('ca000000-0000-4000-8000-000000000079', 'ea000000-0000-4000-8000-000000000079', '91000003000180', 'Cliente A', 'manual'),
  ('cb000000-0000-4000-8000-000000000079', 'eb000000-0000-4000-8000-000000000079', '91000004000125', 'Cliente B', 'manual');
insert into public.relatorio (id, escritorio_id, cliente_id, competencia, linguagem, secoes, dados, versao_regras, versao_modelo, criado_por) values
  ('11000000-0000-4000-8000-000000000079', 'ea000000-0000-4000-8000-000000000079', 'ca000000-0000-4000-8000-000000000079', '2026-11-01', 'dono', array['resumo'], '{"x":1}', '1.0.0', 1, 'a1000000-0000-4000-8000-000000000079'),
  ('12000000-0000-4000-8000-000000000079', 'eb000000-0000-4000-8000-000000000079', 'cb000000-0000-4000-8000-000000000079', '2026-11-01', 'dono', array['resumo'], '{"x":2}', '1.0.0', 1, 'b1000000-0000-4000-8000-000000000079');

insert into public.relatorio (id, escritorio_id, cliente_id, competencia, linguagem, secoes, situacao, dados, versao_regras, versao_modelo, criado_por, criado_em, gerado_em, iniciado_em, arquivo_caminho) values
  ('21000000-0000-4000-8000-000000000079', 'ea000000-0000-4000-8000-000000000079', 'ca000000-0000-4000-8000-000000000079', '2025-01-01', 'dono', array['resumo'], 'pronto', '{"x":1}', '1', 1, 'a1000000-0000-4000-8000-000000000079', now() - interval '13 months', now() - interval '12 months 1 day', null, 'velho.pdf'),
  ('22000000-0000-4000-8000-000000000079', 'ea000000-0000-4000-8000-000000000079', 'ca000000-0000-4000-8000-000000000079', '2025-02-01', 'dono', array['resumo'], 'pronto', '{"x":1}', '1', 1, 'a1000000-0000-4000-8000-000000000079', now() - interval '11 months', now() - interval '11 months', null, 'novo.pdf'),
  ('23000000-0000-4000-8000-000000000079', 'ea000000-0000-4000-8000-000000000079', 'ca000000-0000-4000-8000-000000000079', '2026-01-01', 'dono', array['resumo'], 'rascunho', '{}', '1', 1, 'a1000000-0000-4000-8000-000000000079', now() - interval '8 days', null, null, null),
  ('24000000-0000-4000-8000-000000000079', 'ea000000-0000-4000-8000-000000000079', 'ca000000-0000-4000-8000-000000000079', '2026-02-01', 'dono', array['resumo'], 'rascunho', '{}', '1', 1, 'a1000000-0000-4000-8000-000000000079', now() - interval '6 days', null, null, null),
  ('25000000-0000-4000-8000-000000000079', 'ea000000-0000-4000-8000-000000000079', 'ca000000-0000-4000-8000-000000000079', '2026-03-01', 'dono', array['resumo'], 'gerando', '{}', '1', 1, 'a1000000-0000-4000-8000-000000000079', now() - interval '1 hour', null, now() - interval '11 minutes', null),
  ('26000000-0000-4000-8000-000000000079', 'ea000000-0000-4000-8000-000000000079', 'ca000000-0000-4000-8000-000000000079', '2026-04-01', 'dono', array['resumo'], 'gerando', '{}', '1', 1, 'a1000000-0000-4000-8000-000000000079', now() - interval '1 hour', null, now() - interval '5 minutes', null);

set local role service_role;
create temp table devolvidos as select * from public.limpar_relatorios(100);
grant select on devolvidos to public;
select is((select count(*)::int from devolvidos), 1, 'devolve só o PDF de mais de 12 meses');
select is((select caminho from devolvidos), 'velho.pdf', 'e é o do prazo vencido');
reset role;

select is((select count(*)::int from public.relatorio where id = '23000000-0000-4000-8000-000000000079'), 0, 'rascunho de 8 dias some');
select is((select count(*)::int from public.relatorio where id = '24000000-0000-4000-8000-000000000079'), 1, 'rascunho de 6 dias fica');
select is((select situacao::text from public.relatorio where id = '25000000-0000-4000-8000-000000000079'), 'na_fila', 'gerando parado há 11 minutos volta para a fila');
select is((select situacao::text from public.relatorio where id = '26000000-0000-4000-8000-000000000079'), 'gerando', 'gerando há 5 minutos fica');
select is((select count(*)::int from pgmq.q_relatorios where message ->> 'relatorioId' = '25000000-0000-4000-8000-000000000079'), 1, 'a mensagem do desencalhe entra na fila');
select is((select apagado_em is null from public.relatorio where id = '21000000-0000-4000-8000-000000000079'), true, 'o PDF velho só é marcado depois de sair do Storage');
select is((select apagado_em is null and arquivo_caminho = 'novo.pdf' from public.relatorio where id = '22000000-0000-4000-8000-000000000079'), true, 'o de 11 meses não é tocado');

set local role service_role;
select is(public.marcar_relatorios_apagados(array['21000000-0000-4000-8000-000000000079', '22000000-0000-4000-8000-000000000079']::uuid[]), 2, 'marcar apaga o retrato dos pronto indicados');
reset role;
select is((select count(*)::int from public.relatorio where id = '21000000-0000-4000-8000-000000000079' and apagado_em is not null and dados = '{}'::jsonb and arquivo_caminho is null), 1, 'perde arquivo e retrato, fica a linha de controle');

-- Quem executa
select is(has_function_privilege('authenticated', 'public.limpar_relatorios(integer)', 'execute'), false, 'authenticated não limpa');
select is(has_function_privilege('authenticated', 'public.iniciar_relatorio(uuid)', 'execute'), false, 'authenticated não inicia');
select is(has_function_privilege('anon', 'public.criar_rascunho_do_relatorio(uuid, date, text, text[], jsonb, text, text, text)', 'execute'), false, 'anon não cria');
select is(has_function_privilege('service_role', 'public.limpar_relatorios(integer)', 'execute'), true, 'service_role limpa');
select is((select count(*)::int from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('criar_rascunho_do_relatorio', 'editar_recado_do_relatorio', 'pedir_geracao_do_relatorio', 'detalhe_do_relatorio', 'caminho_do_relatorio', 'apagar_relatorio')
  and obj_description(p.oid, 'pg_proc') like 'rpc: %'), 6, 'as seis funções da pessoa levam o comentário rpc:');
select is((select active from cron.job where jobname = 'limpar-relatorios'), false, 'a rotina nasce desligada');

select * from finish();
rollback;
