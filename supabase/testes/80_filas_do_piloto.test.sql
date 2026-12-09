-- Base do piloto: filas avisos e relatorios, lista fechada e limpeza do arquivo das duas.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

select is(
  (select count(*)::int from pgmq.list_queues() where queue_name in ('avisos', 'relatorios')),
  2, 'as duas filas do piloto existem');

select is(privado.fila_conhecida('avisos'), true, 'avisos está na lista fechada');
select is(privado.fila_conhecida('relatorios'), true, 'relatorios está na lista fechada');
select is(privado.fila_conhecida('lotes'), true, 'as filas da onda 2 continuam na lista');
select is(privado.fila_conhecida('qualquer'), false, 'fila desconhecida continua fora da lista');
select is(has_function_privilege('authenticated', 'privado.fila_conhecida(text)', 'execute'), false,
  'authenticated não executa a lista');

select is(has_function_privilege('authenticated', 'public.fila_limpar_arquivo(integer)', 'execute'), false,
  'authenticated não executa a limpeza');
select is(has_function_privilege('anon', 'public.fila_limpar_arquivo(integer)', 'execute'), false,
  'anon não executa a limpeza');
select is(has_function_privilege('service_role', 'public.fila_limpar_arquivo(integer)', 'execute'), true,
  'o service_role executa a limpeza');

set local role service_role;
select throws_ok($$ select public.fila_enviar('qualquer', '{}'::jsonb) $$, '22023', 'fila desconhecida',
  'a fila fora da lista segue recusada');
create temporary table prova_piloto on commit drop as
  select public.fila_enviar('avisos', '{"avisoId": "prova"}'::jsonb) as id_aviso,
         public.fila_enviar('relatorios', '{"relatorioId": "prova"}'::jsonb) as id_relatorio;
select is((select count(*)::int from public.fila_ler('avisos', 30, 100) l where l.id = (select id_aviso from prova_piloto)),
  1, 'o service_role enfileira e lê em avisos');
select is((select count(*)::int from public.fila_ler('relatorios', 30, 100) l where l.id = (select id_relatorio from prova_piloto)),
  1, 'o service_role enfileira e lê em relatorios');
reset role;

-- Uma mensagem velha (31 dias) e uma recente (29 dias) arquivadas em cada fila nova.
create temporary table ids_piloto (fila text, velha bigint, recente bigint) on commit drop;
do $$
declare
  f text;
  id_velha bigint;
  id_recente bigint;
begin
  foreach f in array array['avisos', 'relatorios'] loop
    id_velha := pgmq.send(f, '{"x": "velha"}'::jsonb);
    id_recente := pgmq.send(f, '{"x": "recente"}'::jsonb);
    perform pgmq.archive(f, id_velha);
    perform pgmq.archive(f, id_recente);
    execute format('update pgmq.%I set archived_at = now() - interval ''31 days'' where msg_id = $1', 'a_' || f) using id_velha;
    execute format('update pgmq.%I set archived_at = now() - interval ''29 days'' where msg_id = $1', 'a_' || f) using id_recente;
    insert into ids_piloto values (f, id_velha, id_recente);
  end loop;
end $$;

select is((select public.fila_limpar_arquivo(30)) >= 2, true, 'a limpeza apaga ao menos os dois arquivos velhos');
select is(
  (select count(*)::int from pgmq.a_avisos where msg_id in (select velha from ids_piloto where fila = 'avisos'))
  + (select count(*)::int from pgmq.a_relatorios where msg_id in (select velha from ids_piloto where fila = 'relatorios')),
  0, 'o arquivo com mais de 30 dias saiu das duas filas');
select is(
  (select count(*)::int from pgmq.a_avisos where msg_id in (select recente from ids_piloto where fila = 'avisos'))
  + (select count(*)::int from pgmq.a_relatorios where msg_id in (select recente from ids_piloto where fila = 'relatorios')),
  2, 'o arquivo com menos de 30 dias fica nas duas filas');

select * from finish();
rollback;
