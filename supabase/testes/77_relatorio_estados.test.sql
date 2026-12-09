-- Relatório (007): estados, fila atômica, rascunho vencido e conta suspensa.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000077', 'authenticated', 'authenticated', 'dono-a77@teste.local', now(), '{"nome":"Dono A"}'),
  ('00000000-0000-0000-0000-000000000000', 'a2000000-0000-4000-8000-000000000077', 'authenticated', 'authenticated', 'analista-a77@teste.local', now(), '{"nome":"Analista A"}'),
  ('00000000-0000-0000-0000-000000000000', 'a3000000-0000-4000-8000-000000000077', 'authenticated', 'authenticated', 'leitura-a77@teste.local', now(), '{"nome":"Leitura A"}'),
  ('00000000-0000-0000-0000-000000000000', 'b1000000-0000-4000-8000-000000000077', 'authenticated', 'authenticated', 'dono-b77@teste.local', now(), '{"nome":"Dono B"}');
insert into public.escritorio (id, cnpj, nome) values
  ('ea000000-0000-4000-8000-000000000077', '91000001000191', 'Escritorio A'),
  ('eb000000-0000-4000-8000-000000000077', '91000002000136', 'Escritorio B');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000077', 'a1000000-0000-4000-8000-000000000077', 'dono', 'Dono A'),
  ('ea000000-0000-4000-8000-000000000077', 'a2000000-0000-4000-8000-000000000077', 'analista', 'Analista A'),
  ('ea000000-0000-4000-8000-000000000077', 'a3000000-0000-4000-8000-000000000077', 'leitura', 'Leitura A'),
  ('eb000000-0000-4000-8000-000000000077', 'b1000000-0000-4000-8000-000000000077', 'dono', 'Dono B');
insert into public.cliente (id, escritorio_id, cnpj, razao_social, origem) values
  ('ca000000-0000-4000-8000-000000000077', 'ea000000-0000-4000-8000-000000000077', '91000003000180', 'Cliente A', 'manual'),
  ('cb000000-0000-4000-8000-000000000077', 'eb000000-0000-4000-8000-000000000077', '91000004000125', 'Cliente B', 'manual');
insert into public.relatorio (id, escritorio_id, cliente_id, competencia, linguagem, secoes, dados, versao_regras, versao_modelo, criado_por) values
  ('11000000-0000-4000-8000-000000000077', 'ea000000-0000-4000-8000-000000000077', 'ca000000-0000-4000-8000-000000000077', '2026-11-01', 'dono', array['resumo'], '{"x":1}', '1.0.0', 1, 'a1000000-0000-4000-8000-000000000077'),
  ('12000000-0000-4000-8000-000000000077', 'eb000000-0000-4000-8000-000000000077', 'cb000000-0000-4000-8000-000000000077', '2026-11-01', 'dono', array['resumo'], '{"x":2}', '1.0.0', 1, 'b1000000-0000-4000-8000-000000000077');

-- Dono A: o rascunho existente volta; outra linguagem cria
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000077","role":"authenticated"}';
set local role authenticated;
select is((select id from public.criar_rascunho_do_relatorio('ca000000-0000-4000-8000-000000000077', '2026-11-01', 'dono', array['resumo'], '{"versaoDoModelo":1}', null, 'reserva', '1.0.0')),
  '11000000-0000-4000-8000-000000000077'::uuid, 'criar devolve o rascunho que já existe');
select is((select criado from public.criar_rascunho_do_relatorio('ca000000-0000-4000-8000-000000000077', '2026-11-01', 'dono', array['resumo'], '{"versaoDoModelo":1}', null, 'reserva', '1.0.0')),
  false, 'e diz que não criou');
select is((select criado from public.criar_rascunho_do_relatorio('ca000000-0000-4000-8000-000000000077', '2026-11-01', 'fiscal', array['resumo'], '{"versaoDoModelo":1}', 'Texto', 'ia', '1.0.0')),
  true, 'outra linguagem cria um novo');
select is((select count(*)::int from public.criar_rascunho_do_relatorio('cb000000-0000-4000-8000-000000000077', '2026-11-01', 'dono', array['resumo'], '{}', null, 'reserva', '1.0.0')),
  0, 'cliente do B não cria');
select is(public.detalhe_do_relatorio('12000000-0000-4000-8000-000000000077'), null, 'detalhe do B é nulo');
select isnt(public.detalhe_do_relatorio('11000000-0000-4000-8000-000000000077'), null, 'detalhe do A sai com o retrato');
select is(public.editar_recado_do_relatorio('11000000-0000-4000-8000-000000000077', 'Novo recado'), true, 'edita o recado do rascunho');
select is(public.pedir_geracao_do_relatorio('11000000-0000-4000-8000-000000000077', 'req-1')::text, 'na_fila', 'pedir muda para na_fila');
select is(public.pedir_geracao_do_relatorio('11000000-0000-4000-8000-000000000077', 'req-2')::text, 'na_fila', 'pedir de novo devolve o estado');
select throws_ok($$select public.editar_recado_do_relatorio('11000000-0000-4000-8000-000000000077', 'x')$$, 'P0001', 'situacao_invalida', 'só edita rascunho');
select throws_ok($$select public.apagar_relatorio('11000000-0000-4000-8000-000000000077')$$, 'P0001', 'situacao_invalida', 'na fila não se apaga');
reset role;

select is((select count(*)::int from pgmq.q_relatorios where message ->> 'relatorioId' = '11000000-0000-4000-8000-000000000077'), 1, 'uma mensagem só na fila, na mesma transação');
select is((select recado from public.relatorio where id = '11000000-0000-4000-8000-000000000077'), 'Novo recado', 'recado gravado');
select is((select dados #>> '{recado,origem}' from public.relatorio where id = '11000000-0000-4000-8000-000000000077'), 'editado', 'retrato leva a origem editado');

-- Worker: na_fila para gerando para pronto; transição inválida
set local role service_role;
select is(public.iniciar_relatorio('11000000-0000-4000-8000-000000000077'), true, 'iniciar: na_fila para gerando');
select is(public.iniciar_relatorio('11000000-0000-4000-8000-000000000077'), false, 'iniciar de novo não retoma o que acabou de começar');
select is((public.contexto_do_relatorio('11000000-0000-4000-8000-000000000077') ->> 'podeEscrever')::boolean, true, 'contexto diz que a conta escreve');
select is(public.concluir_relatorio('11000000-0000-4000-8000-000000000077', 'a/b/c.pdf', 1000, 2, 90, null), true, 'concluir: gerando para pronto');
select is(public.concluir_relatorio('11000000-0000-4000-8000-000000000077', 'a/b/c.pdf', 1000, 2, 90, null), false, 'concluir duas vezes não repete');
select is(public.falhar_relatorio('11000000-0000-4000-8000-000000000077', 'armazenamento'), false, 'pronto não falha');
select is(public.iniciar_relatorio('12000000-0000-4000-8000-000000000077'), false, 'rascunho não inicia sem ir para a fila');
reset role;
select is((select count(*)::int from public.evento_auditoria where acao = 'relatorio.gerado' and alvo_id = '11000000-0000-4000-8000-000000000077'), 1, 'trilha relatorio.gerado');

-- Falhou não volta; vencido e conta suspensa
update public.relatorio set situacao = 'falhou', motivo_falha = 'erro_ao_montar' where id = '11000000-0000-4000-8000-000000000077';
insert into public.relatorio (id, escritorio_id, cliente_id, competencia, linguagem, secoes, dados, versao_regras, versao_modelo, criado_por, criado_em) values
  ('13000000-0000-4000-8000-000000000077', 'ea000000-0000-4000-8000-000000000077', 'ca000000-0000-4000-8000-000000000077', '2026-03-01', 'dono', array['resumo'], '{}', '1', 1, 'a1000000-0000-4000-8000-000000000077', now() - interval '25 hours');
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000077","role":"authenticated"}';
set local role authenticated;
select throws_ok($$select public.pedir_geracao_do_relatorio('11000000-0000-4000-8000-000000000077', 'r')$$, 'P0001', 'situacao_invalida', 'falhou não volta para a fila');
select throws_ok($$select public.pedir_geracao_do_relatorio('13000000-0000-4000-8000-000000000077', 'r')$$, 'P0001', 'rascunho_vencido', 'rascunho de mais de 24 h é recusado');
reset role;
update public.assinatura set situacao = 'suspensa' where escritorio_id = 'ea000000-0000-4000-8000-000000000077';
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000077","role":"authenticated"}';
set local role authenticated;
select throws_ok($$select * from public.criar_rascunho_do_relatorio('ca000000-0000-4000-8000-000000000077', '2026-02-01', 'dono', array['resumo'], '{}', null, 'reserva', '1.0.0')$$, 'P0001', 'conta_suspensa', 'conta suspensa não cria');
select throws_ok($$select public.editar_recado_do_relatorio('13000000-0000-4000-8000-000000000077', 'x')$$, 'P0001', 'conta_suspensa', 'conta suspensa não edita');
select throws_ok($$select public.pedir_geracao_do_relatorio('13000000-0000-4000-8000-000000000077', 'r')$$, 'P0001', 'conta_suspensa', 'conta suspensa não gera');
reset role;

-- Índice único parcial: um em aberto só
select throws_ok($$insert into public.relatorio (escritorio_id, cliente_id, competencia, linguagem, secoes, dados, versao_regras, versao_modelo, criado_por) values ('ea000000-0000-4000-8000-000000000077', 'ca000000-0000-4000-8000-000000000077', '2026-03-01', 'dono', array['resumo'], '{}', '1', 1, 'a1000000-0000-4000-8000-000000000077')$$, '23505', null, 'só um em aberto por chave');

select * from finish();
rollback;
