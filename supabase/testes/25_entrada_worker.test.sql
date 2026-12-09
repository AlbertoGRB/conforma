-- Entrada de notas: o que o worker usa (cadastro automático dentro do plano e assinatura registrada depois).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into public.escritorio (id, cnpj, nome) values
  ('ea500000-0000-4000-8000-000000000001', '91000011000127', 'Escritorio W'),
  ('eb500000-0000-4000-8000-000000000001', '91000012000171', 'Escritorio X');
insert into public.cliente (id, escritorio_id, cnpj, razao_social, origem) values
  ('ca500000-0000-4000-8000-000000000001', 'ea500000-0000-4000-8000-000000000001', '91000013000116', 'Cliente W', 'manual');
insert into public.lote (id, escritorio_id, origem, situacao) values
  ('1a500000-0000-4000-8000-000000000001', 'ea500000-0000-4000-8000-000000000001', 'upload', 'lendo');

-- plano com um CNPJ só: o primeiro já está em uso, então o cadastro automático nasce pausado
update public.plano set limite_cnpjs = 1
  where codigo = (select plano from public.assinatura where escritorio_id = 'ea500000-0000-4000-8000-000000000001');

set local role service_role;
select is((select criado from public.cadastrar_cliente_do_xml('ea500000-0000-4000-8000-000000000001', '91000014000160', 'Novo Ltda', null, null, 'SP', null, null)), true, 'cadastra o cliente do XML');
select is((select situacao::text from public.cliente where escritorio_id = 'ea500000-0000-4000-8000-000000000001' and cnpj = '91000014000160'), 'pausado', 'no limite do plano o cliente nasce pausado');
select is((select criado from public.cadastrar_cliente_do_xml('ea500000-0000-4000-8000-000000000001', '91000014000160', 'Novo Ltda', null, null, 'SP', null, null)), false, 'o mesmo CNPJ não cria de novo');
select is((select situacao::text from public.cliente where escritorio_id = 'ea500000-0000-4000-8000-000000000001' and cnpj = '91000014000160'), 'pausado', 'e continua pausado');

-- com folga no plano, nasce ativo
reset role;
update public.plano set limite_cnpjs = 50
  where codigo = (select plano from public.assinatura where escritorio_id = 'ea500000-0000-4000-8000-000000000001');
set local role service_role;
select is((select criado from public.cadastrar_cliente_do_xml('ea500000-0000-4000-8000-000000000001', '91000015000105', 'Outro Ltda', null, null, null, null, null)), true, 'cadastra de novo');
select is((select situacao::text from public.cliente where escritorio_id = 'ea500000-0000-4000-8000-000000000001' and cnpj = '91000015000105'), 'ativo', 'cabendo no plano o cliente nasce ativo');

-- assinatura registrada depois: só do escritório dono da nota
reset role;
insert into public.nota (id, escritorio_id, cliente_id, lote_id, chave, modelo, numero, emitida_em, competencia,
  situacao, assinatura, valor_total, caminho_xml, lida, versao_leitor) values
  ('2a500000-0000-4000-8000-000000000001', 'ea500000-0000-4000-8000-000000000001', 'ca500000-0000-4000-8000-000000000001',
   '1a500000-0000-4000-8000-000000000001', '35261191000013000116550010000000011000000011', 'nfe', '1',
   '2026-11-05T10:00:00-03:00', '2026-11-01', 'lida', 'ausente', 10.00, 'x.xml', '{}', 'teste-1'),
  ('2b500000-0000-4000-8000-000000000001', 'ea500000-0000-4000-8000-000000000001', 'ca500000-0000-4000-8000-000000000001',
   '1a500000-0000-4000-8000-000000000001', '35261191000013000116550010000000021000000022', 'nfe', '2',
   '2026-11-05T10:00:00-03:00', '2026-11-01', 'lida', 'ausente', 10.00, 'y.xml', '{}', 'teste-1');
set local role service_role;
select is(public.registrar_assinaturas('ea500000-0000-4000-8000-000000000001',
  array['2a500000-0000-4000-8000-000000000001', '2b500000-0000-4000-8000-000000000001']::uuid[],
  array['valida', 'invalida']::public.assinatura_nota[]), 2, 'registra as duas assinaturas');
select is((select assinatura::text from public.nota where id = '2a500000-0000-4000-8000-000000000001'), 'valida', 'a primeira ficou válida');
select is((select assinatura::text from public.nota where id = '2b500000-0000-4000-8000-000000000001'), 'invalida', 'a segunda ficou inválida');
select is(public.registrar_assinaturas('eb500000-0000-4000-8000-000000000001',
  array['2a500000-0000-4000-8000-000000000001']::uuid[], array['invalida']::public.assinatura_nota[]), 0, 'outro escritório não mexe na nota');
select is((select assinatura::text from public.nota where id = '2a500000-0000-4000-8000-000000000001'), 'valida', 'e a assinatura não muda');
select throws_ok($$select public.registrar_assinaturas('ea500000-0000-4000-8000-000000000001', array['2a500000-0000-4000-8000-000000000001']::uuid[], array[]::public.assinatura_nota[])$$, '22023', 'tamanhos_diferentes', 'listas de tamanhos diferentes são recusadas');

-- só o servidor executa
reset role;
select is(has_function_privilege('authenticated', 'public.registrar_assinaturas(uuid, uuid[], public.assinatura_nota[])', 'execute'), false, 'authenticated não registra assinatura');
select is(has_function_privilege('anon', 'public.registrar_assinaturas(uuid, uuid[], public.assinatura_nota[])', 'execute'), false, 'anon não registra assinatura');
select is(has_function_privilege('service_role', 'public.registrar_assinaturas(uuid, uuid[], public.assinatura_nota[])', 'execute'), true, 'o servidor registra');

-- rotina da quarentena vencida
select is((select count(*)::int from cron.job where jobname = 'limpar-quarentena-vencida' and command like '%limpar_quarentena_vencida%' and not active), 1, 'a limpeza da quarentena existe e nasce desligada');

select * from finish();
rollback;
