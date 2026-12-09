-- Filas da onda 2: só o service_role usa, só as filas da spec existem; catálogo de planos sem preço.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

select is(
  (select count(*)::int from pgmq.list_queues()
    where queue_name in ('lotes', 'analises', 'cobranca', 'mensagens', 'whatsapp_eventos', 'rotinas')),
  6, 'as seis filas da onda 2 existem');

select is(has_function_privilege('authenticated', 'public.fila_enviar(text, jsonb, integer)', 'execute'),
  false, 'authenticated não enfileira');
select is(has_function_privilege('authenticated', 'public.fila_ler(text, integer, integer)', 'execute'),
  false, 'authenticated não lê fila');
select is(has_function_privilege('authenticated', 'public.fila_apagar(text, bigint)', 'execute'),
  false, 'authenticated não apaga da fila');
select is(has_function_privilege('authenticated', 'public.fila_arquivar(text, bigint)', 'execute'),
  false, 'authenticated não arquiva');
select is(has_function_privilege('authenticated', 'public.fila_adiar(text, bigint, integer)', 'execute'),
  false, 'authenticated não adia');

set local role service_role;

select throws_ok($$ select public.fila_enviar('qualquer', '{}'::jsonb) $$, '22023', 'fila desconhecida',
  'fila fora da lista é recusada');

create temporary table prova_fila on commit drop as
  select public.fila_enviar('rotinas', '{"rotina": "prova_pgtap"}'::jsonb) as id;

select is(
  (select count(*)::int from public.fila_ler('rotinas', 30, 100) l
    where l.id = (select id from prova_fila) and l.mensagem ->> 'rotina' = 'prova_pgtap' and l.tentativas = 1),
  1, 'o service_role enfileira e lê a mensagem, com a contagem de tentativas');

select is(
  (select count(*)::int from public.fila_ler('rotinas', 30, 100) l where l.id = (select id from prova_fila)),
  0, 'a mensagem lida fica escondida durante a visibilidade');

select is(public.fila_adiar('rotinas', (select id from prova_fila), 0), true, 'adiar devolve a mensagem');
select is(public.fila_apagar('rotinas', (select id from prova_fila)), true, 'apagar tira a mensagem da fila');

reset role;

select is((select count(*)::int from public.plano where preco_centavos is null), 3,
  'os três planos nascem sem preço');
select is((select limite_cnpjs from public.plano where codigo = 'escritorio'), 60,
  'o plano Escritório vai até 60 CNPJs');
select is((select limite_pessoas from public.plano where codigo = 'carteira'), null::int,
  'o plano Carteira não limita pessoas');

select * from finish();
rollback;
