begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000073', 'authenticated', 'authenticated', 'dono@teste.local', now(), '{}'),
  ('00000000-0000-0000-0000-000000000000', 'a2000000-0000-4000-8000-000000000073', 'authenticated', 'authenticated', 'analista@teste.local', now(), '{}'),
  ('00000000-0000-0000-0000-000000000000', 'a3000000-0000-4000-8000-000000000073', 'authenticated', 'authenticated', 'leitura@teste.local', now(), '{}'),
  ('00000000-0000-0000-0000-000000000000', 'a4000000-0000-4000-8000-000000000073', 'authenticated', 'authenticated', 'outro@teste.local', now(), '{}');
insert into public.escritorio (id, cnpj, nome) values
  ('ea000000-0000-4000-8000-000000000073', '91000001000191', 'Escritorio A'),
  ('eb000000-0000-4000-8000-000000000073', '91000002000136', 'Escritorio B');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000073', 'a1000000-0000-4000-8000-000000000073', 'dono', 'Dono'),
  ('ea000000-0000-4000-8000-000000000073', 'a2000000-0000-4000-8000-000000000073', 'analista', 'Analista'),
  ('ea000000-0000-4000-8000-000000000073', 'a3000000-0000-4000-8000-000000000073', 'leitura', 'Leitura'),
  ('eb000000-0000-4000-8000-000000000073', 'a4000000-0000-4000-8000-000000000073', 'dono', 'Outro');
insert into public.cliente (id, escritorio_id, cnpj, razao_social, origem) values
  ('ca000000-0000-4000-8000-000000000073', 'ea000000-0000-4000-8000-000000000073', '91000003000180', 'Cliente A', 'manual'),
  ('cb000000-0000-4000-8000-000000000073', 'eb000000-0000-4000-8000-000000000073', '91000004000125', 'Cliente B', 'manual');
insert into public.contato_cliente (id, escritorio_id, cliente_id, nome, telefone, email, recebe_avisos) values
  ('c1000000-0000-4000-8000-000000000073', 'ea000000-0000-4000-8000-000000000073', 'ca000000-0000-4000-8000-000000000073', 'Contato Fficticio', '+5511900000000', 'contato@cliente.test', true),
  ('c2000000-0000-4000-8000-000000000073', 'ea000000-0000-4000-8000-000000000073', 'ca000000-0000-4000-8000-000000000073', 'Contato Mudo', null, null, true),
  ('c3000000-0000-4000-8000-000000000073', 'ea000000-0000-4000-8000-000000000073', 'ca000000-0000-4000-8000-000000000073', 'Contato Sem Aviso', null, 'sem@cliente.test', false);
insert into public.nota (id, escritorio_id, cliente_id, chave, modelo, numero, emitida_em, competencia,
  situacao, assinatura, valor_total, caminho_xml, lida, versao_leitor) values
  ('2a000000-0000-4000-8000-000000000073', 'ea000000-0000-4000-8000-000000000073', 'ca000000-0000-4000-8000-000000000073',
   '35261191000003000180550010000000701000000011', 'nfe', '18204', '2026-11-05T10:00:00-03:00', '2026-11-01', 'lida', 'valida', 100.00, 'a.xml',
   '{"ambiente":"producao","emitente":{"cnpj":"91000003000180","razaoSocial":"Emitente Ficticio","uf":"MG","municipioIbge":"3127107","simples":false},
     "destinatario":{"tipo":"cpf","cnpj":null,"uf":"SP","municipioIbge":"3550308"},
     "itens":[{"n":1,"ncm":"73181500","nbs":null,"cfop":"5102","descricao":"Parafuso ficticio","quantidade":"10","unidade":"CX","cst":"000","cClassTrib":"000001","componentes":{"vProd":"100"}}]}', 'teste-1'),
  ('2b000000-0000-4000-8000-000000000073', 'ea000000-0000-4000-8000-000000000073', 'ca000000-0000-4000-8000-000000000073',
   '35261191000003000180550010000000711000000012', 'nfse', '77', '2026-11-06T10:00:00-03:00', '2026-11-01', 'lida', 'valida', 50.00, null,
   '{"ambiente":"producao","emitente":{"cnpj":"91000003000180","razaoSocial":"Emitente Ficticio","uf":"MG","municipioIbge":"3127107"},
     "destinatario":{"tipo":"cnpj","cnpj":"91000001000191","uf":"SP","municipioIbge":"3550308"},"itens":[],"nfse":{"vServ":"50"}}', 'teste-1');
insert into public.analise (id, escritorio_id, cliente_id, nota_id, resultado, versao_regras, versao_motor, versao_motor_chave,
  versao_leitor, entrada_hash, conferencias, itens) values
  ('aa000000-0000-4000-8000-000000000073', 'ea000000-0000-4000-8000-000000000073', 'ca000000-0000-4000-8000-000000000073', '2a000000-0000-4000-8000-000000000073',
   'com_pendencia', '1.0.0', '{}', 'k', '2.0.0', repeat('a', 64), '{}', '[]');
insert into public.causa (id, escritorio_id, cliente_id, codigo, chave, severidade, pendencias_abertas, pendencias_total, notas_abertas) values
  ('ce000000-0000-4000-8000-000000000073', 'ea000000-0000-4000-8000-000000000073', 'ca000000-0000-4000-8000-000000000073', 'classificacao_incompativel', 'k1', 'bloqueia', 1, 1, 1),
  ('cf000000-0000-4000-8000-000000000073', 'ea000000-0000-4000-8000-000000000073', 'ca000000-0000-4000-8000-000000000073', 'total_nao_fecha', 'k2', 'corrigir', 0, 1, 0);
insert into public.pendencia (id, escritorio_id, cliente_id, nota_id, causa_id, analise_id, primeira_analise_id, codigo, severidade, item, campo, impacto_centavos, dados, detectada_em) values
  ('b1000000-0000-4000-8000-000000000073', 'ea000000-0000-4000-8000-000000000073', 'ca000000-0000-4000-8000-000000000073', '2a000000-0000-4000-8000-000000000073',
   'ce000000-0000-4000-8000-000000000073', 'aa000000-0000-4000-8000-000000000073', 'aa000000-0000-4000-8000-000000000073', 'classificacao_incompativel', 'bloqueia', 1, 'cst', 162527, '{"ncm":"73181500"}', now() - interval '1 hour');
insert into public.whatsapp_escritorio (escritorio_id, instancia, situacao, resposta_automatica, canal_atendimento) values
  ('ea000000-0000-4000-8000-000000000073', 'inst-73', 'conectado', 'resposta', 'atendimento@aurora.test');

-- Aviso (006), nota e trilha: dados sem CPF, nota.vista com dedupe, nota.cpf_exibido só de dono e analista.
set local request.jwt.claims = '{"sub":"a3000000-0000-4000-8000-000000000073","role":"authenticated"}';
set local role authenticated;
select is(public.dados_da_nota('2a000000-0000-4000-8000-000000000073') #>> '{emitente,regime}', 'normal', 'leitura vê os dados, com o regime');
select is(public.dados_da_nota('2a000000-0000-4000-8000-000000000073') #>> '{itens,0,descricao}', 'Parafuso ficticio', 'descrição de NF-e');
select is(public.dados_da_nota('2a000000-0000-4000-8000-000000000073') #>> '{destinatario,tipo}', 'cpf', 'destinatário pessoa física');
select is(public.dados_da_nota('2a000000-0000-4000-8000-000000000073') #>> '{danfse,motivo}', 'nao_e_nfse', 'NF-e não tem DANFSe');
select is(public.dados_da_nota('2b000000-0000-4000-8000-000000000073') #>> '{danfse,motivo}', 'xml_apagado', 'NFS-e sem XML');
select is(public.registrar_cpf_exibido('2a000000-0000-4000-8000-000000000073'), false, 'leitura não pede o CPF');
reset role;

select is((select count(*)::int from public.evento_auditoria where acao = 'nota.vista' and alvo_id = '2a000000-0000-4000-8000-000000000073'), 1, 'duas aberturas seguidas, uma só nota.vista');
select is((select count(*)::int from public.evento_auditoria where acao = 'nota.cpf_exibido'), 0, 'leitura não deixou nota.cpf_exibido');

-- passados 15 minutos, grava de novo
update public.evento_auditoria set criado_em = now() - interval '16 minutes' where acao = 'nota.vista';
set local request.jwt.claims = '{"sub":"a3000000-0000-4000-8000-000000000073","role":"authenticated"}';
set local role authenticated;
select isnt(public.dados_da_nota('2a000000-0000-4000-8000-000000000073'), null, 'abre de novo');
reset role;
select is((select count(*)::int from public.evento_auditoria where acao = 'nota.vista' and alvo_id = '2a000000-0000-4000-8000-000000000073'), 2, 'depois de 15 minutos grava outra');

set local request.jwt.claims = '{"sub":"a2000000-0000-4000-8000-000000000073","role":"authenticated"}';
set local role authenticated;
select is(public.registrar_cpf_exibido('2a000000-0000-4000-8000-000000000073'), true, 'analista pede o CPF');
reset role;
select is((select count(*)::int from public.evento_auditoria where acao = 'nota.cpf_exibido' and detalhes = '{}'::jsonb), 1, 'grava nota.cpf_exibido sem detalhe');

set local request.jwt.claims = '{"sub":"a4000000-0000-4000-8000-000000000073","role":"authenticated"}';
set local role authenticated;
select is(public.dados_da_nota('2a000000-0000-4000-8000-000000000073'), null, 'outro escritório recebe nulo');
select is(public.registrar_cpf_exibido('2a000000-0000-4000-8000-000000000073'), false, 'e não registra CPF');
reset role;

select is((select count(*)::int from public.evento_auditoria where acao like 'nota.%' and escritorio_id = 'eb000000-0000-4000-8000-000000000073'), 0, 'nada na trilha do B');

select * from finish();
rollback;
