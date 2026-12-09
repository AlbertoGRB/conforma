-- Exportação (020): funções, trilha, bucket privado, expiração e rotina desligada.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- As contagens abaixo rodam como superusuário e olham o banco inteiro: limpa o que o e2e deixou.
truncate public.escritorio cascade;
delete from pgmq.q_rotinas where message ->> 'rotina' = 'gerar_exportacoes';

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000097', 'authenticated', 'authenticated', 'dono-a97@teste.local', now(), '{"nome":"Dono A"}'),
  ('00000000-0000-0000-0000-000000000000', 'a2000000-0000-4000-8000-000000000097', 'authenticated', 'authenticated', 'analista-a97@teste.local', now(), '{"nome":"Analista A"}'),
  ('00000000-0000-0000-0000-000000000000', 'a3000000-0000-4000-8000-000000000097', 'authenticated', 'authenticated', 'leitura-a97@teste.local', now(), '{"nome":"Leitura A"}'),
  ('00000000-0000-0000-0000-000000000000', 'b1000000-0000-4000-8000-000000000097', 'authenticated', 'authenticated', 'dono-b97@teste.local', now(), '{"nome":"Dono B"}');
insert into public.escritorio (id, cnpj, nome) values
  ('ea000000-0000-4000-8000-000000000097', '91000001000191', 'Escritorio A'),
  ('eb000000-0000-4000-8000-000000000097', '91000002000136', 'Escritorio B');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000097', 'a1000000-0000-4000-8000-000000000097', 'dono', 'Dono A'),
  ('ea000000-0000-4000-8000-000000000097', 'a2000000-0000-4000-8000-000000000097', 'analista', 'Analista A'),
  ('ea000000-0000-4000-8000-000000000097', 'a3000000-0000-4000-8000-000000000097', 'leitura', 'Leitura A'),
  ('eb000000-0000-4000-8000-000000000097', 'b1000000-0000-4000-8000-000000000097', 'dono', 'Dono B');

/* ---------- Bucket ---------- */
select is((select public from storage.buckets where id = 'exportacoes'), false, 'bucket exportacoes é privado');
select is((select allowed_mime_types from storage.buckets where id = 'exportacoes'), array['application/zip'], 'bucket só aceita ZIP');
select is((select count(*)::int from pg_policies where schemaname = 'storage' and tablename = 'objects'
  and (coalesce(qual, '') like '%exportacoes%' or coalesce(with_check, '') like '%exportacoes%')), 0, 'nenhuma política do bucket: nem authenticated nem anon leem');

/* ---------- Pedido: só o dono, mesmo com a conta em só leitura ---------- */
set local request.jwt.claims = '{"sub":"a2000000-0000-4000-8000-000000000097","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.pedir_exportacao('ea000000-0000-4000-8000-000000000097')), 0, 'analista não pede');
reset role;
set local request.jwt.claims = '{"sub":"a3000000-0000-4000-8000-000000000097","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.pedir_exportacao('ea000000-0000-4000-8000-000000000097')), 0, 'leitura não pede');
reset role;
set local request.jwt.claims = '{"sub":"b1000000-0000-4000-8000-000000000097","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.pedir_exportacao('ea000000-0000-4000-8000-000000000097')), 0, 'dono de outro escritório não pede por este');
reset role;
select is((select count(*)::int from public.exportacao), 0, 'nada foi criado pelos pedidos negados');

set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000097","role":"authenticated"}';
set local role authenticated;
create temp table pedido on commit drop as select * from public.pedir_exportacao('ea000000-0000-4000-8000-000000000097');
grant select on pedido to public;
select is((select criado from pedido), true, 'dono pede e cria');
select is((select count(*)::int from public.pedir_exportacao('ea000000-0000-4000-8000-000000000097') where criado = false and id = (select id from pedido)), 1, 'pedir de novo devolve o que já está em andamento');
reset role;
select is((select count(*)::int from public.exportacao), 1, 'só um pedido em andamento');
select is((select count(*)::int from pgmq.q_rotinas where message ->> 'rotina' = 'gerar_exportacoes'), 1, 'o pedido enfileirou uma mensagem só, sem dado');
select is((select count(*)::int from public.evento_auditoria where acao = 'exportacao.pedida'), 1, 'o pedido deixa trilha');
select is((select detalhes from public.evento_auditoria where acao = 'exportacao.pedida'), '{}'::jsonb, 'a trilha do pedido não leva texto nem valor');

-- A conta em só leitura ou cancelada não impede a exportação
select is((select count(*)::int from information_schema.routines where routine_schema = 'public' and routine_name = 'pedir_exportacao' and routine_definition like '%conta_escreve%'), 0, 'pedir_exportacao não exige conta ativa');

/* ---------- Baixar: só pronta, só dono, só dentro do prazo ---------- */
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000097","role":"authenticated"}';
set local role authenticated;
select throws_ok($$select public.caminho_da_exportacao((select id from pedido))$$, 'P0001', 'situacao_invalida', 'em andamento não baixa');
reset role;

set local role service_role;
select is(public.iniciar_exportacao((select id from pedido)), true, 'worker inicia');
select is(public.iniciar_exportacao((select id from pedido)), false, 'a trava impede o segundo consumidor');
select is(public.devolver_exportacao((select id from pedido)), true, 'falha passageira devolve para a fila');
select is((select count(*)::int from public.exportacoes_para_gerar(10)), 1, 'e a rotina enxerga o pedido de novo');
select is(public.iniciar_exportacao((select id from pedido)), true, 'worker inicia de novo');
select is(public.concluir_exportacao((select id from pedido), 1234), true, 'worker conclui');
select is(public.concluir_exportacao((select id from pedido), 1234), false, 'concluir duas vezes não vale');
reset role;
select is((select situacao::text from public.exportacao), 'pronta', 'situação pronta');
select is((select expira_em - pronta_em from public.exportacao), interval '7 days', 'o ZIP vale 7 dias');
select is((select count(*)::int from public.evento_auditoria where acao = 'exportacao.gerada'), 1, 'trilha da geração');

set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000097","role":"authenticated"}';
set local role authenticated;
select is(public.caminho_da_exportacao((select id from pedido)), 'ea000000-0000-4000-8000-000000000097/' || (select id from pedido)::text || '.zip', 'dono recebe o caminho <escritorio>/<id>.zip');
reset role;
select is((select count(*)::int from public.evento_auditoria where acao = 'exportacao.baixada'), 1, 'cada download deixa uma linha na trilha');
select is((select detalhes from public.evento_auditoria where acao = 'exportacao.baixada'), '{}'::jsonb, 'a trilha do download não leva texto nem valor');

set local request.jwt.claims = '{"sub":"a2000000-0000-4000-8000-000000000097","role":"authenticated"}';
set local role authenticated;
select is(public.caminho_da_exportacao((select id from pedido)), null, 'analista não baixa');
reset role;
set local request.jwt.claims = '{"sub":"b1000000-0000-4000-8000-000000000097","role":"authenticated"}';
set local role authenticated;
select is(public.caminho_da_exportacao((select id from pedido)), null, 'dono de outro escritório não baixa');
reset role;
select is((select count(*)::int from public.evento_auditoria where acao = 'exportacao.baixada'), 1, 'quem não pode não deixa trilha de download');

/* ---------- Expiração ---------- */
update public.exportacao set expira_em = now() - interval '1 minute';
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000097","role":"authenticated"}';
set local role authenticated;
select throws_ok($$select public.caminho_da_exportacao((select id from pedido))$$, 'P0001', 'situacao_invalida', 'depois do prazo não baixa, mesmo antes da rotina rodar');
reset role;

set local role service_role;
create temp table vencidas on commit drop as select * from public.limpar_exportacoes(100);
grant select on vencidas to public;
select is((select caminho from vencidas), 'ea000000-0000-4000-8000-000000000097/' || (select id from pedido)::text || '.zip', 'a rotina devolve o ZIP vencido para sair do Storage');
select is(public.marcar_exportacoes_expiradas(array(select exportacao_id from vencidas)), 1, 'e só depois marca como expirada');
reset role;
select is((select situacao::text from public.exportacao), 'expirada', 'situação expirada');

/* ---------- Falha ---------- */
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000097","role":"authenticated"}';
set local role authenticated;
select lives_ok($$select * from public.pedir_exportacao('ea000000-0000-4000-8000-000000000097')$$, 'depois de expirar, o dono pede outra');
reset role;
set local role service_role;
select is(public.falhar_exportacao((select id from public.exportacao where situacao = 'na_fila'), 'erro_ao_montar'), true, 'worker marca a falha com um código');
reset role;
select is((select erro from public.exportacao where situacao = 'falhou'), 'erro_ao_montar', 'o erro é só o código');

/* ---------- Quem executa o quê ---------- */
select is(has_function_privilege('authenticated', 'public.concluir_exportacao(uuid, bigint)', 'execute'), false, 'authenticated não conclui exportação');
select is(has_function_privilege('authenticated', 'public.iniciar_exportacao(uuid)', 'execute'), false, 'authenticated não inicia exportação');
select is(has_function_privilege('authenticated', 'public.limpar_exportacoes(integer)', 'execute'), false, 'authenticated não limpa exportações');
select is(has_function_privilege('anon', 'public.pedir_exportacao(uuid)', 'execute'), false, 'anon não pede exportação');
select is(has_function_privilege('authenticated', 'public.pedir_exportacao(uuid)', 'execute'), true, 'authenticated executa pedir_exportacao');
select is(has_function_privilege('service_role', 'public.exportacoes_orfas(integer)', 'execute'), true, 'service_role executa a varredura de órfãos');
select is(has_function_privilege('authenticated', 'public.exportacoes_orfas(integer)', 'execute'), false, 'authenticated não varre órfãos');

/* ---------- Rotina ---------- */
select is((select count(*)::int from cron.job where jobname = 'expirar-exportacoes'), 1, 'a rotina expirar-exportacoes existe');
select is((select active from cron.job where jobname = 'expirar-exportacoes'), false, 'e nasce desligada');

select * from finish();
rollback;
