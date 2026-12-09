-- Análise (004), tabelas: isolamento entre escritórios nas oito tabelas e escrita fechada.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000062', 'authenticated', 'authenticated', 'dono-a62@teste.local', now(), '{"nome":"Dono A"}'),
  ('00000000-0000-0000-0000-000000000000', 'b1000000-0000-4000-8000-000000000062', 'authenticated', 'authenticated', 'dono-b62@teste.local', now(), '{"nome":"Dono B"}');
insert into public.escritorio (id, cnpj, nome) values
  ('ea000000-0000-4000-8000-000000000062', '91000001000191', 'Escritorio A'),
  ('eb000000-0000-4000-8000-000000000062', '91000002000136', 'Escritorio B');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000062', 'a1000000-0000-4000-8000-000000000062', 'dono', 'Dono A'),
  ('eb000000-0000-4000-8000-000000000062', 'b1000000-0000-4000-8000-000000000062', 'dono', 'Dono B');
insert into public.cliente (id, escritorio_id, cnpj, razao_social, origem) values
  ('ca000000-0000-4000-8000-000000000062', 'ea000000-0000-4000-8000-000000000062', '91000003000180', 'Cliente A', 'manual'),
  ('cb000000-0000-4000-8000-000000000062', 'eb000000-0000-4000-8000-000000000062', '91000004000125', 'Cliente B', 'manual');
insert into public.nota (id, escritorio_id, cliente_id, chave, modelo, numero, emitida_em, competencia,
  situacao, assinatura, valor_total, caminho_xml, lida, versao_leitor) values
  ('2a000000-0000-4000-8000-000000000062', 'ea000000-0000-4000-8000-000000000062', 'ca000000-0000-4000-8000-000000000062',
   '35261191000003000180550010000000621000000011', 'nfe', '1', '2026-11-05T10:00:00-03:00', '2026-11-01', 'lida', 'valida', 100.00, 'a.xml', '{}', 'teste-1'),
  ('2b000000-0000-4000-8000-000000000062', 'eb000000-0000-4000-8000-000000000062', 'cb000000-0000-4000-8000-000000000062',
   '35261191000004000125550010000000621000000012', 'nfe', '1', '2026-11-05T10:00:00-03:00', '2026-11-01', 'lida', 'valida', 100.00, 'b.xml', '{}', 'teste-1');
insert into public.analise (id, escritorio_id, cliente_id, nota_id, resultado, versao_regras, versao_motor, versao_motor_chave,
  versao_leitor, entrada_hash, conferencias, itens) values
  ('aa000000-0000-4000-8000-000000000062', 'ea000000-0000-4000-8000-000000000062', 'ca000000-0000-4000-8000-000000000062', '2a000000-0000-4000-8000-000000000062',
   'com_pendencia', '1.0.0', '{}', 'k', '2.0.0', repeat('a', 64), '{}', '[]'),
  ('ab000000-0000-4000-8000-000000000062', 'eb000000-0000-4000-8000-000000000062', 'cb000000-0000-4000-8000-000000000062', '2b000000-0000-4000-8000-000000000062',
   'com_pendencia', '1.0.0', '{}', 'k', '2.0.0', repeat('b', 64), '{}', '[]');
insert into public.analise_atual (nota_id, escritorio_id, cliente_id, competencia, analise_id, resultado) values
  ('2a000000-0000-4000-8000-000000000062', 'ea000000-0000-4000-8000-000000000062', 'ca000000-0000-4000-8000-000000000062', '2026-11-01', 'aa000000-0000-4000-8000-000000000062', 'com_pendencia'),
  ('2b000000-0000-4000-8000-000000000062', 'eb000000-0000-4000-8000-000000000062', 'cb000000-0000-4000-8000-000000000062', '2026-11-01', 'ab000000-0000-4000-8000-000000000062', 'com_pendencia');
insert into public.causa (id, escritorio_id, cliente_id, codigo, chave, severidade) values
  ('c1000000-0000-4000-8000-000000000062', 'ea000000-0000-4000-8000-000000000062', 'ca000000-0000-4000-8000-000000000062', 'base_diferente', 'nfe', 'corrigir'),
  ('c2000000-0000-4000-8000-000000000062', 'eb000000-0000-4000-8000-000000000062', 'cb000000-0000-4000-8000-000000000062', 'base_diferente', 'nfe', 'corrigir');
insert into public.pendencia (id, escritorio_id, cliente_id, nota_id, causa_id, analise_id, primeira_analise_id, codigo, severidade) values
  ('d1000000-0000-4000-8000-000000000062', 'ea000000-0000-4000-8000-000000000062', 'ca000000-0000-4000-8000-000000000062', '2a000000-0000-4000-8000-000000000062',
   'c1000000-0000-4000-8000-000000000062', 'aa000000-0000-4000-8000-000000000062', 'aa000000-0000-4000-8000-000000000062', 'base_diferente', 'corrigir'),
  ('d2000000-0000-4000-8000-000000000062', 'eb000000-0000-4000-8000-000000000062', 'cb000000-0000-4000-8000-000000000062', '2b000000-0000-4000-8000-000000000062',
   'c2000000-0000-4000-8000-000000000062', 'ab000000-0000-4000-8000-000000000062', 'ab000000-0000-4000-8000-000000000062', 'base_diferente', 'corrigir');
insert into public.nota_faltando (escritorio_id, cliente_id, tipo, modelo, serie, numero_de, numero_ate) values
  ('ea000000-0000-4000-8000-000000000062', 'ca000000-0000-4000-8000-000000000062', 'numeracao', 'nfe', '1', 5, 5),
  ('eb000000-0000-4000-8000-000000000062', 'cb000000-0000-4000-8000-000000000062', 'numeracao', 'nfe', '1', 5, 5);
insert into public.config_simples_cliente (cliente_id, escritorio_id, c_ativ_sn) values
  ('ca000000-0000-4000-8000-000000000062', 'ea000000-0000-4000-8000-000000000062', '01'),
  ('cb000000-0000-4000-8000-000000000062', 'eb000000-0000-4000-8000-000000000062', '01');
insert into public.aliquota_simples_cliente (cliente_id, competencia, escritorio_id, p_ibs, p_cbs) values
  ('ca000000-0000-4000-8000-000000000062', '2026-11-01', 'ea000000-0000-4000-8000-000000000062', 0.1, 0.9),
  ('cb000000-0000-4000-8000-000000000062', '2026-11-01', 'eb000000-0000-4000-8000-000000000062', 0.1, 0.9);
insert into public.aliquota_referencia (vigencia_inicio, cbs, ibs_estadual, ibs_municipal, fonte) values
  ('2027-01-01', 8.8, 0.1, 0.0, 'teste62');

-- Dono do A
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000062","role":"authenticated"}';
set local role authenticated;

select is((select count(*)::int from public.analise), 1, 'analise: A vê só a sua');
select is((select count(*)::int from public.analise_atual), 1, 'analise_atual: A vê só a sua');
select is((select count(*)::int from public.causa), 1, 'causa: A vê só a sua');
select is((select count(*)::int from public.pendencia), 1, 'pendencia: A vê só a sua');
select is((select count(*)::int from public.nota_faltando), 1, 'nota_faltando: A vê só a sua');
select is((select count(*)::int from public.config_simples_cliente), 1, 'config_simples_cliente: A vê só a sua');
select is((select count(*)::int from public.aliquota_simples_cliente), 1, 'aliquota_simples_cliente: A vê só a sua');
select is((select count(*)::int from public.aliquota_referencia where fonte = 'teste62'), 1, 'aliquota_referencia: global, A lê');

select is((select count(*)::int from public.pendencia where escritorio_id = 'eb000000-0000-4000-8000-000000000062'), 0, 'pendencia: A não lê a do B');
select is((select count(*)::int from public.causa where escritorio_id = 'eb000000-0000-4000-8000-000000000062'), 0, 'causa: A não lê a do B');

select throws_ok($$insert into public.causa (escritorio_id, cliente_id, codigo, chave, severidade) values ('eb000000-0000-4000-8000-000000000062', 'cb000000-0000-4000-8000-000000000062', 'x', 'y', 'revisar')$$, '42501', null, 'causa: A não cria em B');
select throws_ok($$update public.pendencia set situacao = 'corrigida' where id = 'd2000000-0000-4000-8000-000000000062'$$, '42501', null, 'pendencia: A não altera a do B');
reset role;

-- Dono do B
set local request.jwt.claims = '{"sub":"b1000000-0000-4000-8000-000000000062","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.analise where escritorio_id = 'ea000000-0000-4000-8000-000000000062'), 0, 'analise: B não lê a do A');
select is((select count(*)::int from public.nota_faltando where escritorio_id = 'ea000000-0000-4000-8000-000000000062'), 0, 'nota_faltando: B não lê a do A');
reset role;

-- Forma: o banco recusa o que a spec proíbe
select throws_ok($$insert into public.pendencia (escritorio_id, cliente_id, nota_id, causa_id, analise_id, primeira_analise_id, codigo, severidade)
  values ('eb000000-0000-4000-8000-000000000062', 'cb000000-0000-4000-8000-000000000062', '2b000000-0000-4000-8000-000000000062', 'c2000000-0000-4000-8000-000000000062',
  'ab000000-0000-4000-8000-000000000062', 'ab000000-0000-4000-8000-000000000062', 'base_diferente', 'revisar')$$, '23505', null, 'pendencia: nota, código, item e campo são únicos');
select throws_ok($$insert into public.pendencia (escritorio_id, cliente_id, nota_id, causa_id, analise_id, primeira_analise_id, codigo, severidade, item, dados)
  values ('eb000000-0000-4000-8000-000000000062', 'cb000000-0000-4000-8000-000000000062', '2b000000-0000-4000-8000-000000000062', 'c2000000-0000-4000-8000-000000000062',
  'ab000000-0000-4000-8000-000000000062', 'ab000000-0000-4000-8000-000000000062', 'base_diferente', 'revisar', 9, jsonb_build_object('x', repeat('x', 5000)))$$, '23514', null, 'pendencia: dados acima de 4 KB é recusado');
select throws_ok($$insert into public.pendencia (escritorio_id, cliente_id, nota_id, causa_id, analise_id, primeira_analise_id, codigo, severidade, item, dados)
  values ('eb000000-0000-4000-8000-000000000062', 'cb000000-0000-4000-8000-000000000062', '2b000000-0000-4000-8000-000000000062', 'c2000000-0000-4000-8000-000000000062',
  'ab000000-0000-4000-8000-000000000062', 'ab000000-0000-4000-8000-000000000062', 'base_diferente', 'revisar', 10, '[]'::jsonb)$$, '23514', null, 'pendencia: dados que não é objeto é recusado');
select throws_ok($$insert into public.pendencia (escritorio_id, cliente_id, nota_id, causa_id, analise_id, primeira_analise_id, codigo, severidade, item)
  values ('ea000000-0000-4000-8000-000000000062', 'cb000000-0000-4000-8000-000000000062', '2b000000-0000-4000-8000-000000000062', 'c2000000-0000-4000-8000-000000000062',
  'ab000000-0000-4000-8000-000000000062', 'ab000000-0000-4000-8000-000000000062', 'base_diferente', 'revisar', 8)$$, '23503', null, 'pendencia: cliente de outro escritório é recusado pela chave composta');

select * from finish();
rollback;
