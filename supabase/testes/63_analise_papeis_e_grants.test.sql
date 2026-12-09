-- Análise (004), tabelas: leitura vê, ninguém escreve pela API, itens fora do select, análise só de inclusão.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a3000000-0000-4000-8000-000000000063', 'authenticated', 'authenticated', 'leitura63@teste.local', now(), '{"nome":"Leitura"}'),
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000063', 'authenticated', 'authenticated', 'dono63@teste.local', now(), '{"nome":"Dono"}');
insert into public.escritorio (id, cnpj, nome) values ('ea000000-0000-4000-8000-000000000063', '91000001000191', 'Escritorio A');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000063', 'a3000000-0000-4000-8000-000000000063', 'leitura', 'Leitura'),
  ('ea000000-0000-4000-8000-000000000063', 'a1000000-0000-4000-8000-000000000063', 'dono', 'Dono');
insert into public.cliente (id, escritorio_id, cnpj, razao_social, origem) values
  ('ca000000-0000-4000-8000-000000000063', 'ea000000-0000-4000-8000-000000000063', '91000003000180', 'Cliente A', 'manual');
insert into public.nota (id, escritorio_id, cliente_id, chave, modelo, numero, emitida_em, competencia,
  situacao, assinatura, valor_total, caminho_xml, lida, versao_leitor) values
  ('2a000000-0000-4000-8000-000000000063', 'ea000000-0000-4000-8000-000000000063', 'ca000000-0000-4000-8000-000000000063',
   '35261191000003000180550010000000631000000011', 'nfe', '1', '2026-11-05T10:00:00-03:00', '2026-11-01', 'lida', 'valida', 100.00, 'a.xml', '{}', 'teste-1');
insert into public.analise (id, escritorio_id, cliente_id, nota_id, resultado, versao_regras, versao_motor, versao_motor_chave,
  versao_leitor, entrada_hash, conferencias, itens) values
  ('aa000000-0000-4000-8000-000000000063', 'ea000000-0000-4000-8000-000000000063', 'ca000000-0000-4000-8000-000000000063', '2a000000-0000-4000-8000-000000000063',
   'conforme', '1.0.0', '{}', 'k', '2.0.0', repeat('a', 64), '{}', '[{"memoria": "calculo"}]');
insert into public.aliquota_referencia (vigencia_inicio, cbs, ibs_estadual, ibs_municipal, fonte) values ('2027-01-01', 8.8, 0.1, 0.0, 'teste63');

-- Estrutura
select is(
  (select count(*)::int from pg_class c where c.relnamespace = 'public'::regnamespace and c.relrowsecurity
    and c.relname in ('analise', 'analise_atual', 'causa', 'pendencia', 'nota_faltando', 'config_simples_cliente', 'aliquota_simples_cliente', 'aliquota_referencia')),
  8, 'as oito tabelas novas têm RLS ligada');
select is(
  (select count(distinct p.polrelid)::int from pg_policy p
    where p.polrelid::regclass::text in ('analise', 'analise_atual', 'causa', 'pendencia', 'nota_faltando', 'config_simples_cliente', 'aliquota_simples_cliente', 'aliquota_referencia')),
  8, 'as oito têm política');
select is(
  (select count(*)::int from pg_policy p
    where p.polrelid::regclass::text in ('analise', 'analise_atual', 'causa', 'pendencia', 'nota_faltando', 'config_simples_cliente', 'aliquota_simples_cliente', 'aliquota_referencia')
      and p.polcmd <> 'r'),
  0, 'só existe política de select');

-- GRANT: nenhuma escrita para authenticated e nada para anon
select is(
  (select count(*)::int from unnest(array['analise', 'analise_atual', 'causa', 'pendencia', 'nota_faltando', 'config_simples_cliente', 'aliquota_simples_cliente', 'aliquota_referencia']) t
    where has_any_column_privilege('authenticated', ('public.' || t)::regclass, 'insert, update')
       or has_table_privilege('authenticated', ('public.' || t)::regclass, 'delete, truncate')),
  0, 'authenticated não escreve em nenhuma das oito');
select is(
  (select count(*)::int from unnest(array['analise', 'analise_atual', 'causa', 'pendencia', 'nota_faltando', 'config_simples_cliente', 'aliquota_simples_cliente', 'aliquota_referencia']) t
    where has_any_column_privilege('anon', ('public.' || t)::regclass, 'select, insert, update')),
  0, 'anon não alcança nenhuma das oito');
select is(has_column_privilege('authenticated', 'public.analise', 'itens', 'select'), false, 'analise.itens fica fora do select');
select is(has_column_privilege('authenticated', 'public.analise', 'conferencias', 'select'), true, 'analise.conferencias sai no select');
select is(has_table_privilege('authenticated', 'privado.numeracao_pendente', 'select'), false, 'privado.numeracao_pendente é fechada');

-- Análise só de inclusão, até para o service_role; referência só leitura
select is(has_table_privilege('service_role', 'public.analise', 'insert'), true, 'service_role inclui análise');
select is(has_table_privilege('service_role', 'public.analise', 'update'), false, 'service_role não atualiza análise');
select is(has_table_privilege('service_role', 'public.analise', 'delete'), false, 'service_role não apaga análise');
select is(has_table_privilege('service_role', 'public.aliquota_referencia', 'insert'), false, 'service_role não escreve na referência');
select is(has_table_privilege('service_role', 'public.pendencia', 'update'), true, 'service_role atualiza pendência (pelas funções)');

-- Papel leitura lê, mas não vê a memória de cálculo nem escreve
set local request.jwt.claims = '{"sub":"a3000000-0000-4000-8000-000000000063","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.analise), 1, 'leitura lê a análise');
select is((select count(*)::int from public.aliquota_referencia where fonte = 'teste63'), 1, 'leitura lê a referência');
select throws_ok($$select itens from public.analise$$, '42501', null, 'leitura não lê analise.itens pelo select direto');
select throws_ok($$update public.analise set resultado = 'conforme'$$, '42501', null, 'leitura não altera análise');
select throws_ok($$delete from public.causa$$, '42501', null, 'leitura não apaga causa');
reset role;

-- Dono também não escreve direto
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000063","role":"authenticated"}';
set local role authenticated;
select throws_ok($$insert into public.config_simples_cliente (cliente_id, escritorio_id, c_ativ_sn) values ('ca000000-0000-4000-8000-000000000063', 'ea000000-0000-4000-8000-000000000063', '01')$$, '42501', null, 'dono não grava o Simples direto (só pela função)');
select throws_ok($$update public.nota_faltando set situacao = 'ignorada'$$, '42501', null, 'dono não ignora nota faltando direto');
reset role;

-- Forma
select throws_ok($$insert into public.config_simples_cliente (cliente_id, escritorio_id, c_ativ_sn) values ('ca000000-0000-4000-8000-000000000063', 'ea000000-0000-4000-8000-000000000063', '1')$$, '23514', null, 'atividade do Simples tem dois dígitos');
select throws_ok($$insert into public.analise (escritorio_id, cliente_id, nota_id, resultado, versao_regras, versao_motor, versao_motor_chave, versao_leitor, entrada_hash, conferencias, itens)
  values ('ea000000-0000-4000-8000-000000000063', 'ca000000-0000-4000-8000-000000000063', '2a000000-0000-4000-8000-000000000063', 'conforme', '1.0.0', '{}', 'k', '2.0.0', 'curto', '{}', '[]')$$, '23514', null, 'hash da entrada tem 64 hexadecimais');
select throws_ok($$insert into public.analise (escritorio_id, cliente_id, nota_id, resultado, versao_regras, versao_motor, versao_motor_chave, versao_leitor, entrada_hash, conferencias, itens)
  values ('ea000000-0000-4000-8000-000000000063', 'ca000000-0000-4000-8000-000000000063', '2a000000-0000-4000-8000-000000000063', 'conforme', '1.0.0', '{}', 'k', '2.0.0', repeat('a', 64), '{}', '[]')$$, '23505', null, 'a mesma análise não entra duas vezes');
select throws_ok($$insert into public.analise_atual (nota_id, escritorio_id, cliente_id, competencia, analise_id, resultado, primeira_conclusiva)
  values ('2a000000-0000-4000-8000-000000000063', 'ea000000-0000-4000-8000-000000000063', 'ca000000-0000-4000-8000-000000000063', '2026-11-01', 'aa000000-0000-4000-8000-000000000063', 'conforme', 'nao_apurado')$$, '23514', null, 'primeira conclusiva só conforme ou com pendência');

select * from finish();
rollback;
