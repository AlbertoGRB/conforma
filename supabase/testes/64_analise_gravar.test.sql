-- Análise (004), gravar: idempotência, primeira conclusiva fixa, dados fora da lista e dados grandes recusados.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- O Supabase local é dividido com o e2e e com quem está testando, e as rotinas daqui varrem o banco
-- inteiro: a prova começa sem os escritórios que já estão lá. A transação desfaz tudo no fim.
truncate public.escritorio cascade;

insert into public.escritorio (id, cnpj, nome) values
  ('ea000000-0000-4000-8000-000000000064', '91000001000191', 'Escritorio A'),
  ('eb000000-0000-4000-8000-000000000064', '91000002000136', 'Escritorio B');
insert into public.cliente (id, escritorio_id, cnpj, razao_social, origem) values
  ('ca000000-0000-4000-8000-000000000064', 'ea000000-0000-4000-8000-000000000064', '91000003000180', 'Cliente A', 'manual'),
  ('cb000000-0000-4000-8000-000000000064', 'eb000000-0000-4000-8000-000000000064', '91000004000125', 'Cliente B', 'manual');
insert into public.nota (id, escritorio_id, cliente_id, chave, modelo, numero, serie, emitida_em, competencia,
  situacao, assinatura, valor_total, caminho_xml, lida, versao_leitor) values
  ('2a000000-0000-4000-8000-000000000064', 'ea000000-0000-4000-8000-000000000064', 'ca000000-0000-4000-8000-000000000064',
   '35261191000003000180550010000000641000000011', 'nfe', '641', '1', '2026-11-05T10:00:00-03:00', '2026-11-01', 'lida', 'valida', 100.00, 'a.xml', '{}', '2.0.0');

create function pg_temp.analise(p_hash text, p_resultado text, p_pendencias jsonb default '[]', p_conferidos jsonb default '["cbs_diferente"]')
returns jsonb language sql as $$
  select jsonb_build_object(
    'resultado', p_resultado, 'simulado', false, 'versaoRegras', '1.0.0',
    'versaoMotor', '{"regimeRegular": {"versaoApp": "1.7.2"}}'::jsonb, 'versaoMotorChave', 'rr=1.7.2/V0073/2026-11-09;sn=-',
    'versaoLeitor', '2.0.0', 'entradaHash', repeat(p_hash, 64), 'conferencias', '{"leiaute": "ok"}'::jsonb,
    'itens', '[]'::jsonb, 'naoApurado', '[]'::jsonb, 'duracaoMs', 12, 'pendencias', p_pendencias, 'conferidos', p_conferidos);
$$;

create function pg_temp.pend(p_dados jsonb default '{"aliquotaDeclarada": "1.00"}')
returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object(
    'codigo', 'cbs_diferente', 'severidade', 'corrigir', 'item', 1, 'campo', 'vCBS', 'declarado', '10.00', 'motor', '9.00',
    'unidade', 'reais', 'impactoCentavos', '100', 'dados', p_dados, 'chaveDaCausa', '1.00>0.90/000001'));
$$;

-- Idempotência
select is((select (public.gravar_analise('ea000000-0000-4000-8000-000000000064', '2a000000-0000-4000-8000-000000000064',
  pg_temp.analise('a', 'com_pendencia', pg_temp.pend())))->>'criada'), 'true', 'a primeira gravação cria a análise');
select is((select (public.gravar_analise('ea000000-0000-4000-8000-000000000064', '2a000000-0000-4000-8000-000000000064',
  pg_temp.analise('a', 'com_pendencia', pg_temp.pend())))->>'criada'), 'false', 'a mesma mensagem não cria outra');
select is((select count(*)::int from public.analise), 1, 'uma análise só');
select is((select count(*)::int from public.pendencia), 1, 'uma pendência só');
select is((select count(*)::int from public.causa), 1, 'uma causa só');
select is((select pendencias_abertas from public.analise_atual), 1, 'a nota tem uma pendência aberta');
select is((select pior_severidade::text from public.analise_atual), 'corrigir', 'pior severidade da nota');
select is((select primeira_conclusiva::text from public.analise_atual), 'com_pendencia', 'primeira conclusiva é com pendência');

-- Entrada nova gera análise nova ao lado; a primeira conclusiva não muda
select is((select (public.gravar_analise('ea000000-0000-4000-8000-000000000064', '2a000000-0000-4000-8000-000000000064',
  pg_temp.analise('b', 'conforme')))->>'criada'), 'true', 'entrada nova gera análise nova');
select is((select count(*)::int from public.analise), 2, 'as duas análises ficam');
select is((select primeira_conclusiva::text from public.analise_atual), 'com_pendencia', 'a primeira conclusiva é fixa: corrigir depois não melhora');
select is((select resultado::text from public.analise_atual), 'conforme', 'a análise atual é a nova');
select is((select situacao::text from public.pendencia), 'obsoleta', 'a reanálise que não acha mais a pendência a deixa obsoleta');
select is((select situacao::text from public.causa), 'obsoleta', 'causa sem pendência aberta fica obsoleta');
select is((select pendencias_abertas from public.analise_atual), 0, 'nenhuma pendência aberta na nota');

-- Código que a reanálise não conferiu não é tocado
select public.gravar_analise('ea000000-0000-4000-8000-000000000064', '2a000000-0000-4000-8000-000000000064',
  pg_temp.analise('c', 'com_pendencia', pg_temp.pend()));
select is((select situacao::text from public.pendencia), 'aberta', 'a pendência volta a aberta quando a reanálise a acha de novo');
select is((select situacao::text from public.causa), 'aberta', 'e a causa também');
select public.gravar_analise('ea000000-0000-4000-8000-000000000064', '2a000000-0000-4000-8000-000000000064',
  pg_temp.analise('d', 'conforme', '[]', '["xml_fora_do_leiaute"]'));
select is((select situacao::text from public.pendencia), 'aberta', 'reanálise que não conferiu o código não marca obsoleta');

-- Dados
select throws_ok($$select public.gravar_analise('ea000000-0000-4000-8000-000000000064', '2a000000-0000-4000-8000-000000000064',
  pg_temp.analise('e', 'com_pendencia', pg_temp.pend('{"nomeDoCliente": "Fulano"}')))$$, '22023', 'dados_fora_da_lista', 'dados com campo fora da lista são recusados');
select throws_ok($$select public.gravar_analise('ea000000-0000-4000-8000-000000000064', '2a000000-0000-4000-8000-000000000064',
  pg_temp.analise('f', 'com_pendencia', pg_temp.pend(jsonb_build_object('mensagemDoLeiaute', repeat('x', 5000)))))$$, '23514', null, 'dados acima de 4 KB são recusados pelo banco');
select is((select count(*)::int from public.analise), 4, 'a recusa não deixou análise pela metade');

-- Nota de outro escritório: nada é gravado
select is(public.gravar_analise('eb000000-0000-4000-8000-000000000064', '2a000000-0000-4000-8000-000000000064',
  pg_temp.analise('g', 'conforme')), null, 'escritório que não é o da nota não grava');

-- Numeração marcada para a rotina
select is((select count(*)::int from privado.numeracao_pendente where cliente_id = 'ca000000-0000-4000-8000-000000000064'), 1, 'a análise marca a numeração do cliente, modelo e série');

-- Quem pode executar
select is(has_function_privilege('authenticated', 'public.gravar_analise(uuid, uuid, jsonb)', 'execute'), false, 'authenticated não grava análise');
select is(has_function_privilege('anon', 'public.contexto_da_analise(uuid)', 'execute'), false, 'anon não lê o contexto');
select is(has_function_privilege('service_role', 'public.gravar_analise(uuid, uuid, jsonb)', 'execute'), true, 'service_role grava');

-- Contexto e varredura
select is((public.contexto_da_analise('2a000000-0000-4000-8000-000000000064'))->>'clienteSituacao', 'ativo', 'o contexto traz a situação do cliente');
select is((public.contexto_da_analise('2a000000-0000-4000-8000-000000000064'))->>'contaSituacao', 'teste', 'e a da conta');
insert into public.nota (id, escritorio_id, cliente_id, chave, modelo, numero, serie, emitida_em, competencia,
  situacao, assinatura, valor_total, caminho_xml, lida, versao_leitor, criado_em) values
  ('2b000000-0000-4000-8000-000000000064', 'ea000000-0000-4000-8000-000000000064', 'ca000000-0000-4000-8000-000000000064',
   '35261191000003000180550010000000651000000011', 'nfe', '651', '1', '2026-11-05T10:00:00-03:00', '2026-11-01', 'lida', 'valida', 100.00, 'b.xml', '{}', '2.0.0', now() - interval '5 minutes');
select is((select count(*)::int from public.notas_sem_analise(100)), 1, 'a varredura acha a nota lida sem análise');
update public.cliente set situacao = 'pausado' where id = 'ca000000-0000-4000-8000-000000000064';
select is((select count(*)::int from public.notas_sem_analise(100)), 0, 'cliente pausado não entra na varredura');
update public.cliente set situacao = 'ativo' where id = 'ca000000-0000-4000-8000-000000000064';
update public.assinatura set situacao = 'suspensa' where escritorio_id = 'ea000000-0000-4000-8000-000000000064';
select is((select count(*)::int from public.notas_sem_analise(100)), 0, 'conta suspensa não entra na varredura');

select * from finish();
rollback;
