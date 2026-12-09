-- 008: assinar, trocar e cancelar ficam na trilha; as rotinas diárias entram na fila rotinas e nascem desligadas.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'dono-a@teste.local', now(), '{}');
insert into public.escritorio (id, cnpj, nome) values
  ('ea000000-0000-4000-8000-000000000001', '91000001000191', 'Escritorio A');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'dono', 'Dono A');

select is((select count(*)::int from public.evento_auditoria where acao like 'plano.%' and escritorio_id = 'ea000000-0000-4000-8000-000000000001'), 0,
  'abrir o teste não gera evento de plano');

update public.assinatura set asaas_cliente_id = 'cus_1', asaas_assinatura_id = 'sub_1' where escritorio_id = 'ea000000-0000-4000-8000-000000000001';
select is((select count(*)::int from public.evento_auditoria where acao = 'plano.assinado' and escritorio_id = 'ea000000-0000-4000-8000-000000000001'), 1, 'assinar fica na trilha');

update public.assinatura set situacao = 'ativa' where escritorio_id = 'ea000000-0000-4000-8000-000000000001';
select is((select count(*)::int from public.evento_auditoria where acao like 'plano.%' and escritorio_id = 'ea000000-0000-4000-8000-000000000001'), 1,
  'mudar só a situação não duplica o evento');

update public.assinatura set plano_proximo = 'essencial' where escritorio_id = 'ea000000-0000-4000-8000-000000000001';
select is((select count(*)::int from public.evento_auditoria where acao = 'plano.trocado' and escritorio_id = 'ea000000-0000-4000-8000-000000000001'), 1, 'agendar a descida fica na trilha');
update public.assinatura set plano = 'essencial', plano_proximo = null where escritorio_id = 'ea000000-0000-4000-8000-000000000001';
select is((select count(*)::int from public.evento_auditoria where acao = 'plano.trocado' and escritorio_id = 'ea000000-0000-4000-8000-000000000001'), 2, 'trocar o plano fica na trilha');

update public.assinatura set cancelada_em = now(), situacao = 'cancelada' where escritorio_id = 'ea000000-0000-4000-8000-000000000001';
select is((select count(*)::int from public.evento_auditoria where acao = 'plano.cancelado' and escritorio_id = 'ea000000-0000-4000-8000-000000000001'), 1, 'cancelar fica na trilha');

select is((select detalhes ->> 'plano' from public.evento_auditoria where acao = 'plano.cancelado' and escritorio_id = 'ea000000-0000-4000-8000-000000000001'), 'essencial',
  'a trilha guarda só o código do plano');
select is((select alvo_tipo from public.evento_auditoria where acao = 'plano.cancelado' and escritorio_id = 'ea000000-0000-4000-8000-000000000001'), 'assinatura', 'alvo é a assinatura');
select ok((select atualizada_em >= now() - interval '1 minute' from public.assinatura where escritorio_id = 'ea000000-0000-4000-8000-000000000001'), 'atualizada_em é carimbada');

-- rotinas
select is(
  (select count(*)::int from cron.job where jobname in ('recalcular-situacoes', 'apagar-contas-canceladas')), 2,
  'as duas rotinas diárias existem');
select is(
  (select count(*)::int from cron.job where jobname in ('recalcular-situacoes', 'apagar-contas-canceladas') and active), 0,
  'nascem desligadas');
select ok(
  (select command like '%fila_enviar(''rotinas'', ''{"rotina": "recalcular_situacoes"}''%' from cron.job where jobname = 'recalcular-situacoes'),
  'recalcular_situacoes entra na fila rotinas');
select ok(
  (select command like '%fila_enviar(''rotinas'', ''{"rotina": "apagar_contas_canceladas"}''%' from cron.job where jobname = 'apagar-contas-canceladas'),
  'apagar_contas_canceladas entra na fila rotinas');

select * from finish();
rollback;
