-- Spec 009 · A função de busca tem search_path fixo e execução só para quem deve; a rotina nasce desligada.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

select is((select p.prosecdef from pg_proc p where p.oid = 'public.buscar_classificacoes(text, text[])'::regprocedure), true, 'a busca é SECURITY DEFINER, porque a tabela não dá SELECT a anon');
select ok((select p.proconfig @> array['search_path=""'] from pg_proc p where p.oid = 'public.buscar_classificacoes(text, text[])'::regprocedure), 'e tem search_path fixo e vazio');
select is((select p.prosecdef from pg_proc p where p.oid = 'public.trocar_tabelas_do_motor(jsonb, jsonb, jsonb, jsonb, jsonb)'::regprocedure), false, 'a troca não é SECURITY DEFINER: quem chama precisa dos GRANTs');
select ok((select p.proconfig @> array['search_path=""'] from pg_proc p where p.oid = 'public.trocar_tabelas_do_motor(jsonb, jsonb, jsonb, jsonb, jsonb)'::regprocedure), 'e também tem search_path fixo');

select is(has_function_privilege('anon', 'public.buscar_classificacoes(text, text[])', 'execute'), true, 'anon executa a busca');
select is(has_function_privilege('anon', 'public.trocar_tabelas_do_motor(jsonb, jsonb, jsonb, jsonb, jsonb)', 'execute'), false, 'anon não executa a troca');
select is(has_function_privilege('authenticated', 'public.trocar_tabelas_do_motor(jsonb, jsonb, jsonb, jsonb, jsonb)', 'execute'), false, 'authenticated não executa a troca');
select is(has_function_privilege('service_role', 'public.trocar_tabelas_do_motor(jsonb, jsonb, jsonb, jsonb, jsonb)', 'execute'), true, 'service_role executa a troca');
select is(has_function_privilege('anon', 'privado.sem_acento(text)', 'execute'), false, 'anon não executa a função de apoio');
select is(has_function_privilege('authenticated', 'privado.sem_acento(text)', 'execute'), false, 'authenticated também não');

select is((select count(*)::int from cron.job where jobname = 'copiar-tabelas-do-motor'), 1, 'a rotina diária existe');
select is((select count(*)::int from cron.job where jobname = 'copiar-tabelas-do-motor' and active), 0, 'e nasce desligada');
select ok((select command like '%copiar_tabelas_do_motor%' and command like '%fila_enviar%' from cron.job where jobname = 'copiar-tabelas-do-motor'), 'e só enfileira o nome na fila rotinas');

select * from finish();
rollback;
