-- Correção da revisão da onda 2: o arquivo das filas lotes, analises, cobranca e rotinas é limpo aos 30 dias.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- Uma mensagem velha (31 dias) e uma recente (29 dias) arquivadas em cada fila.
create temporary table ids_arquivados (fila text, velha bigint, recente bigint) on commit drop;
do $$
declare
  f text;
  id_velha bigint;
  id_recente bigint;
begin
  foreach f in array array['lotes', 'analises', 'cobranca', 'rotinas'] loop
    id_velha := pgmq.send(f, '{"x": "velha"}'::jsonb);
    id_recente := pgmq.send(f, '{"x": "recente"}'::jsonb);
    perform pgmq.archive(f, id_velha);
    perform pgmq.archive(f, id_recente);
    execute format('update pgmq.%I set archived_at = now() - interval ''31 days'' where msg_id = $1', 'a_' || f) using id_velha;
    execute format('update pgmq.%I set archived_at = now() - interval ''29 days'' where msg_id = $1', 'a_' || f) using id_recente;
    insert into ids_arquivados values (f, id_velha, id_recente);
  end loop;
end $$;

select is((select count(*)::int from pgmq.a_lotes where msg_id in (select velha from ids_arquivados where fila = 'lotes')), 1, 'antes: o arquivo velho de lotes existe');

select is(has_function_privilege('authenticated', 'public.fila_limpar_arquivo(integer)', 'execute'), false, 'authenticated não executa a limpeza');
select is(has_function_privilege('anon', 'public.fila_limpar_arquivo(integer)', 'execute'), false, 'anon não executa a limpeza');
select is(has_function_privilege('service_role', 'public.fila_limpar_arquivo(integer)', 'execute'), true, 'o service_role executa');

set local role service_role;
select is((select public.fila_limpar_arquivo(30)) >= 4, true, 'a limpeza apaga ao menos os quatro arquivos velhos');
reset role;

select is(
  (select count(*)::int from pgmq.a_lotes where msg_id in (select velha from ids_arquivados where fila = 'lotes')
     union all select count(*)::int from pgmq.a_analises where msg_id in (select velha from ids_arquivados where fila = 'analises')
     union all select count(*)::int from pgmq.a_cobranca where msg_id in (select velha from ids_arquivados where fila = 'cobranca')
     union all select count(*)::int from pgmq.a_rotinas where msg_id in (select velha from ids_arquivados where fila = 'rotinas')
     order by 1 desc limit 1),
  0, 'o arquivo com mais de 30 dias saiu das quatro filas');
select is(
  (select count(*)::int from pgmq.a_lotes where msg_id in (select recente from ids_arquivados where fila = 'lotes'))
  + (select count(*)::int from pgmq.a_analises where msg_id in (select recente from ids_arquivados where fila = 'analises'))
  + (select count(*)::int from pgmq.a_cobranca where msg_id in (select recente from ids_arquivados where fila = 'cobranca'))
  + (select count(*)::int from pgmq.a_rotinas where msg_id in (select recente from ids_arquivados where fila = 'rotinas')),
  4, 'o arquivo com menos de 30 dias fica nas quatro filas');

select is((select count(*)::int from cron.job where jobname = 'limpar-arquivo-das-filas'), 1, 'a rotina existe no pg_cron');
select is((select active from cron.job where jobname = 'limpar-arquivo-das-filas'), false, 'nasce desligada');
select is(
  (select count(*)::int from cron.job where jobname = 'limpar-arquivo-das-filas' and command like '%"rotina": "limpar_arquivo_das_filas"%' and command like '%fila_enviar(%rotinas%'),
  1, 'enfileira o nome da rotina na fila rotinas');

select * from finish();
rollback;
