-- WhatsApp de avisos (016): as rotinas do pg_cron e a limpeza do texto com mais de 90 dias.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

select is(
  (select count(*)::int from cron.job where jobname in ('apagar-texto-mensagem', 'conferir-whatsapp')),
  2, 'as duas rotinas do WhatsApp existem');
select is(
  (select count(*)::int from cron.job where jobname in ('apagar-texto-mensagem', 'conferir-whatsapp') and active),
  0, 'nascem desligadas');
select is((select schedule from cron.job where jobname = 'conferir-whatsapp'), '*/5 * * * *', 'conferir roda a cada 5 minutos');
select is((select schedule from cron.job where jobname = 'apagar-texto-mensagem'), '40 3 * * *', 'apagar roda uma vez por dia');
select is(
  (select count(*)::int from cron.job where jobname = 'conferir-whatsapp' and command like '%"rotina": "conferir_whatsapp"%'),
  1, 'conferir enfileira o nome da rotina');
select is(
  (select count(*)::int from cron.job where jobname = 'apagar-texto-mensagem' and command like '%"rotina": "apagar_texto_mensagem"%'),
  1, 'apagar enfileira o nome da rotina');
select is(
  (select count(*)::int from cron.job where jobname in ('apagar-texto-mensagem', 'conferir-whatsapp') and command like '%pgmq.send(%rotinas%'),
  2, 'as duas vão para a fila rotinas');

insert into public.escritorio (id, cnpj, nome) values ('ea000000-0000-4000-8000-000000000216', '91000001000191', 'Escritorio A');
insert into public.mensagem (id, escritorio_id, tipo, canal, destino_mascarado, destino_hash, chave_deduplicacao, assunto, texto, situacao, criada_em) values
  ('a0000000-0000-4000-8000-000000000216', 'ea000000-0000-4000-8000-000000000216', 'aviso_cliente', 'whatsapp', 'x', repeat('a', 64), 'velha', 'assunto', 'texto velho', 'enviada', now() - interval '91 days'),
  ('a1000000-0000-4000-8000-000000000216', 'ea000000-0000-4000-8000-000000000216', 'aviso_cliente', 'whatsapp', 'x', repeat('a', 64), 'recente', 'assunto', 'texto recente', 'enviada', now() - interval '89 days');

select is(has_function_privilege('authenticated', 'public.mensagem_apagar_texto_antigo(integer)', 'execute'), false, 'authenticated não executa a limpeza');
select is(has_function_privilege('service_role', 'public.mensagem_apagar_texto_antigo(integer)', 'execute'), true, 'o service_role executa');

set local role service_role;
select is(public.mensagem_apagar_texto_antigo(90), 1, 'apaga o texto de uma mensagem com mais de 90 dias');
reset role;

select is(
  (select texto is null and assunto is null and texto_apagado_em is not null from public.mensagem where chave_deduplicacao = 'velha'),
  true, 'a velha perde texto e assunto e ganha a hora da limpeza');
select is((select texto from public.mensagem where chave_deduplicacao = 'recente'), 'texto recente', 'a recente fica intacta');
select is(
  (select count(*)::int from public.mensagem where escritorio_id = 'ea000000-0000-4000-8000-000000000216'),
  2, 'o histórico continua com as duas linhas');

set local role service_role;
select is(public.mensagem_apagar_texto_antigo(90), 0, 'rodar de novo não apaga nada');
reset role;

select * from finish();
rollback;
