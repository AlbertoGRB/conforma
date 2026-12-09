-- Análise (004), estados: corrigir, ignorar, reabrir, auditoria, papéis, conta suspensa e escritório de fora.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- O Supabase local é dividido com o e2e e com quem está testando, e as rotinas daqui varrem o banco
-- inteiro: a prova começa sem os escritórios que já estão lá. A transação desfaz tudo no fim.
truncate public.escritorio cascade;

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000065', 'authenticated', 'authenticated', 'dono65@teste.local', now(), '{"nome":"Dono"}'),
  ('00000000-0000-0000-0000-000000000000', 'a2000000-0000-4000-8000-000000000065', 'authenticated', 'authenticated', 'analista65@teste.local', now(), '{"nome":"Analista"}'),
  ('00000000-0000-0000-0000-000000000000', 'a3000000-0000-4000-8000-000000000065', 'authenticated', 'authenticated', 'leitura65@teste.local', now(), '{"nome":"Leitura"}'),
  ('00000000-0000-0000-0000-000000000000', 'a4000000-0000-4000-8000-000000000065', 'authenticated', 'authenticated', 'fora65@teste.local', now(), '{"nome":"Fora"}');
insert into public.escritorio (id, cnpj, nome) values
  ('ea000000-0000-4000-8000-000000000065', '91000001000191', 'Escritorio A'),
  ('eb000000-0000-4000-8000-000000000065', '91000002000136', 'Escritorio B');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000065', 'a1000000-0000-4000-8000-000000000065', 'dono', 'Dono'),
  ('ea000000-0000-4000-8000-000000000065', 'a2000000-0000-4000-8000-000000000065', 'analista', 'Analista'),
  ('ea000000-0000-4000-8000-000000000065', 'a3000000-0000-4000-8000-000000000065', 'leitura', 'Leitura'),
  ('eb000000-0000-4000-8000-000000000065', 'a4000000-0000-4000-8000-000000000065', 'dono', 'Fora');
insert into public.cliente (id, escritorio_id, cnpj, razao_social, origem) values
  ('ca000000-0000-4000-8000-000000000065', 'ea000000-0000-4000-8000-000000000065', '91000003000180', 'Cliente A', 'manual');
insert into public.nota (id, escritorio_id, cliente_id, chave, modelo, numero, serie, emitida_em, competencia,
  situacao, assinatura, valor_total, caminho_xml, lida, versao_leitor) values
  ('2a000000-0000-4000-8000-000000000065', 'ea000000-0000-4000-8000-000000000065', 'ca000000-0000-4000-8000-000000000065',
   '35261191000003000180550010000000651000000011', 'nfe', '651', '1', '2026-11-05T10:00:00-03:00', '2026-11-01', 'lida', 'valida', 100.00, 'a.xml', '{}', '2.0.0');

select public.gravar_analise('ea000000-0000-4000-8000-000000000065', '2a000000-0000-4000-8000-000000000065', jsonb_build_object(
  'resultado', 'com_pendencia', 'simulado', false, 'versaoRegras', '1.0.0', 'versaoMotor', '{}'::jsonb,
  'versaoMotorChave', 'k', 'versaoLeitor', '2.0.0', 'entradaHash', repeat('a', 64), 'conferencias', '{}'::jsonb,
  'itens', '[]'::jsonb, 'pendencias', jsonb_build_array(
    jsonb_build_object('codigo', 'cbs_diferente', 'severidade', 'corrigir', 'item', 1, 'campo', 'vCBS', 'impactoCentavos', '100', 'dados', '{}'::jsonb, 'chaveDaCausa', 'k1'),
    jsonb_build_object('codigo', 'total_nao_fecha', 'severidade', 'corrigir', 'item', 0, 'campo', 'vCBS', 'impactoCentavos', '50', 'dados', '{}'::jsonb, 'chaveDaCausa', 'k2')),
  'conferidos', '[]'::jsonb));

-- Dono corrige uma pendência
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000065","role":"authenticated"}';
set local role authenticated;
select is(public.corrigir_pendencia((select id from public.pendencia where codigo = 'cbs_diferente')), 1, 'dono corrige uma pendência');
select is((select pendencias_abertas from public.analise_atual), 1, 'a nota passa a ter uma aberta');
select is(public.corrigir_pendencia((select id from public.pendencia where codigo = 'cbs_diferente')), 0, 'corrigir de novo não muda nada');
select is((select situacao::text from public.causa where codigo = 'cbs_diferente'), 'corrigida', 'a causa de uma pendência só fica corrigida');
select is(public.reabrir_pendencia((select id from public.pendencia where codigo = 'cbs_diferente')), 1, 'dono reabre');
select is((select situacao::text from public.causa where codigo = 'cbs_diferente'), 'aberta', 'e a causa volta a aberta');
select is((select pendencias_abertas from public.analise_atual), 2, 'a nota volta a ter duas abertas');

-- Analista ignora, com motivo da lista
set local request.jwt.claims = '{"sub":"a2000000-0000-4000-8000-000000000065","role":"authenticated"}';
select is(public.ignorar_pendencia((select id from public.pendencia where codigo = 'total_nao_fecha'), 'erro_do_conforma'), 1, 'analista ignora com motivo');
select is((select motivo_ignorar::text from public.pendencia where codigo = 'total_nao_fecha'), 'erro_do_conforma', 'o motivo fica gravado');
select is((select situacao::text from public.causa where codigo = 'total_nao_fecha'), 'ignorada', 'a causa fica ignorada');
select throws_ok($$select public.ignorar_pendencia((select id from public.pendencia where codigo = 'cbs_diferente'), null)$$, '22023', 'motivo_obrigatorio', 'ignorar sem motivo é recusado');
select throws_ok($$select public.ignorar_pendencia((select id from public.pendencia where codigo = 'cbs_diferente'), 'texto livre')$$, '22P02', null, 'motivo fora da lista é recusado');
select is(public.ignorar_causa((select id from public.causa where codigo = 'cbs_diferente'), 'risco_aceito'), 1, 'analista ignora a causa inteira');
select is(public.reabrir_causa((select id from public.causa where codigo = 'cbs_diferente')), 1, 'e reabre');

-- Leitura só vê
set local request.jwt.claims = '{"sub":"a3000000-0000-4000-8000-000000000065","role":"authenticated"}';
select throws_ok($$select public.corrigir_pendencia((select id from public.pendencia where codigo = 'cbs_diferente'))$$, '42501', 'sem_permissao', 'leitura não corrige pendência');
select throws_ok($$select public.corrigir_causa((select id from public.causa where codigo = 'cbs_diferente'))$$, '42501', 'sem_permissao', 'leitura não corrige causa');
select throws_ok($$select public.salvar_simples_do_cliente('ca000000-0000-4000-8000-000000000065', '01', '[]')$$, '42501', 'sem_permissao', 'leitura não grava o Simples');
select throws_ok($$select public.pedir_reanalise('2a000000-0000-4000-8000-000000000065', null, null, 'r1')$$, '42501', 'sem_permissao', 'leitura não pede reanálise');

-- Quem é de outro escritório não vê: nulo (a API responde 404)
set local request.jwt.claims = '{"sub":"a4000000-0000-4000-8000-000000000065","role":"authenticated"}';
select is(public.corrigir_pendencia((select id from public.pendencia limit 1)), null, 'pendência de outro escritório: nulo');
select is((select count(*)::int from public.pendencia), 0, 'e a RLS esconde a linha');
select is(public.corrigir_causa('00000000-0000-4000-8000-000000000000'), null, 'causa que não existe: nulo');
reset role;

-- Auditoria: nada de nome nem valor
select is((select count(*)::int from public.evento_auditoria where acao = 'pendencia.corrigida'), 1, 'a baixa deixa trilha');
select is((select count(*)::int from public.evento_auditoria where acao = 'pendencia.reaberta'), 1, 'a reabertura deixa trilha');
select is((select count(*)::int from public.evento_auditoria where acao = 'pendencia.ignorada' and detalhes->>'motivo' = 'erro_do_conforma'), 1, 'o ignorar leva o motivo');
select is((select count(*)::int from public.evento_auditoria where acao in ('causa.ignorada', 'causa.reaberta')), 2, 'a causa também');
select is((select count(*)::int from public.evento_auditoria where acao like 'pendencia.%' and (detalhes - 'codigo' - 'motivo' - 'quantidade') <> '{}'), 0, 'a trilha só tem código, motivo e quantidade');

-- Conta suspensa bloqueia
update public.assinatura set situacao = 'suspensa' where escritorio_id = 'ea000000-0000-4000-8000-000000000065';
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000065","role":"authenticated"}';
set local role authenticated;
select throws_ok($$select public.corrigir_pendencia((select id from public.pendencia where codigo = 'cbs_diferente'))$$, 'P0001', 'conta_suspensa', 'conta suspensa não corrige');
select throws_ok($$select public.reabrir_causa((select id from public.causa where codigo = 'total_nao_fecha'))$$, 'P0001', 'conta_suspensa', 'nem reabre');
reset role;

-- Aviso de nota faltando e Simples
update public.assinatura set situacao = 'ativa' where escritorio_id = 'ea000000-0000-4000-8000-000000000065';
insert into public.nota_faltando (id, escritorio_id, cliente_id, tipo, modelo, serie, numero_de, numero_ate) values
  ('fa000000-0000-4000-8000-000000000065', 'ea000000-0000-4000-8000-000000000065', 'ca000000-0000-4000-8000-000000000065', 'numeracao', 'nfe', '1', 650, 650);
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000065","role":"authenticated"}';
set local role authenticated;
select is(public.ignorar_nota_faltando('fa000000-0000-4000-8000-000000000065', 'inutilizada'), 1, 'dono ignora o aviso com motivo');
select is(public.ignorar_nota_faltando('fa000000-0000-4000-8000-000000000065', 'inutilizada'), 0, 'ignorar de novo não muda nada');
select is(public.salvar_simples_do_cliente('ca000000-0000-4000-8000-000000000065', '09',
  '[{"competencia": "2026-11", "pIBS": 0.1, "pCBS": 0.9}, {"competencia": "2026-10", "pIBS": 0.1, "pCBS": 0.9}]'), true, 'dono grava o Simples');
select is((select count(*)::int from public.aliquota_simples_cliente), 2, 'duas alíquotas');
select is(public.salvar_simples_do_cliente('ca000000-0000-4000-8000-000000000065', null,
  '[{"competencia": "2026-11", "pIBS": 0.2, "pCBS": 0.8}]'), true, 'a segunda gravação substitui a lista');
select is((select count(*)::int from public.aliquota_simples_cliente), 1, 'o que não veio foi apagado');
select is((select c_ativ_sn from public.config_simples_cliente), null, 'atividade pode voltar a vazia');
select throws_ok($$select public.salvar_simples_do_cliente('ca000000-0000-4000-8000-000000000065', '1', '[]')$$, '23514', null, 'atividade de um dígito é recusada');

-- Reanálise vai para a fila
select is(public.pedir_reanalise('2a000000-0000-4000-8000-000000000065', null, null, 'r2'), 1, 'reanálise de uma nota enfileira uma');
select is(public.pedir_reanalise(null, 'ca000000-0000-4000-8000-000000000065', '2026-11-20', 'r3'), 1, 'reanálise do cliente na competência enfileira as notas dela');
select throws_ok($$select public.pedir_reanalise(null, 'ca000000-0000-4000-8000-000000000065', '2099-01-01', 'r4')$$, 'P0001', 'competencia_futura', 'competência futura é recusada');
reset role;
select is((select count(*)::int from pgmq.q_analises where message->>'motivo' = 'reanalise'), 2, 'as mensagens levam motivo reanalise');

select * from finish();
rollback;
