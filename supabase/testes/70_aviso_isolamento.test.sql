begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000070', 'authenticated', 'authenticated', 'dono@teste.local', now(), '{}'),
  ('00000000-0000-0000-0000-000000000000', 'a2000000-0000-4000-8000-000000000070', 'authenticated', 'authenticated', 'analista@teste.local', now(), '{}'),
  ('00000000-0000-0000-0000-000000000000', 'a3000000-0000-4000-8000-000000000070', 'authenticated', 'authenticated', 'leitura@teste.local', now(), '{}'),
  ('00000000-0000-0000-0000-000000000000', 'a4000000-0000-4000-8000-000000000070', 'authenticated', 'authenticated', 'outro@teste.local', now(), '{}');
insert into public.escritorio (id, cnpj, nome) values
  ('ea000000-0000-4000-8000-000000000070', '91000001000191', 'Escritorio A'),
  ('eb000000-0000-4000-8000-000000000070', '91000002000136', 'Escritorio B');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000070', 'a1000000-0000-4000-8000-000000000070', 'dono', 'Dono'),
  ('ea000000-0000-4000-8000-000000000070', 'a2000000-0000-4000-8000-000000000070', 'analista', 'Analista'),
  ('ea000000-0000-4000-8000-000000000070', 'a3000000-0000-4000-8000-000000000070', 'leitura', 'Leitura'),
  ('eb000000-0000-4000-8000-000000000070', 'a4000000-0000-4000-8000-000000000070', 'dono', 'Outro');
insert into public.cliente (id, escritorio_id, cnpj, razao_social, origem) values
  ('ca000000-0000-4000-8000-000000000070', 'ea000000-0000-4000-8000-000000000070', '91000003000180', 'Cliente A', 'manual'),
  ('cb000000-0000-4000-8000-000000000070', 'eb000000-0000-4000-8000-000000000070', '91000004000125', 'Cliente B', 'manual');
insert into public.contato_cliente (id, escritorio_id, cliente_id, nome, telefone, email, recebe_avisos) values
  ('c1000000-0000-4000-8000-000000000070', 'ea000000-0000-4000-8000-000000000070', 'ca000000-0000-4000-8000-000000000070', 'Contato Fficticio', '+5511900000000', 'contato@cliente.test', true),
  ('c2000000-0000-4000-8000-000000000070', 'ea000000-0000-4000-8000-000000000070', 'ca000000-0000-4000-8000-000000000070', 'Contato Mudo', null, null, true),
  ('c3000000-0000-4000-8000-000000000070', 'ea000000-0000-4000-8000-000000000070', 'ca000000-0000-4000-8000-000000000070', 'Contato Sem Aviso', null, 'sem@cliente.test', false);
insert into public.nota (id, escritorio_id, cliente_id, chave, modelo, numero, emitida_em, competencia,
  situacao, assinatura, valor_total, caminho_xml, lida, versao_leitor) values
  ('2a000000-0000-4000-8000-000000000070', 'ea000000-0000-4000-8000-000000000070', 'ca000000-0000-4000-8000-000000000070',
   '35261191000003000180550010000000701000000011', 'nfe', '18204', '2026-11-05T10:00:00-03:00', '2026-11-01', 'lida', 'valida', 100.00, 'a.xml',
   '{"ambiente":"producao","emitente":{"cnpj":"91000003000180","razaoSocial":"Emitente Ficticio","uf":"MG","municipioIbge":"3127107","simples":false},
     "destinatario":{"tipo":"cpf","cnpj":null,"uf":"SP","municipioIbge":"3550308"},
     "itens":[{"n":1,"ncm":"73181500","nbs":null,"cfop":"5102","descricao":"Parafuso ficticio","quantidade":"10","unidade":"CX","cst":"000","cClassTrib":"000001","componentes":{"vProd":"100"}}]}', 'teste-1'),
  ('2b000000-0000-4000-8000-000000000070', 'ea000000-0000-4000-8000-000000000070', 'ca000000-0000-4000-8000-000000000070',
   '35261191000003000180550010000000711000000012', 'nfse', '77', '2026-11-06T10:00:00-03:00', '2026-11-01', 'lida', 'valida', 50.00, null,
   '{"ambiente":"producao","emitente":{"cnpj":"91000003000180","razaoSocial":"Emitente Ficticio","uf":"MG","municipioIbge":"3127107"},
     "destinatario":{"tipo":"cnpj","cnpj":"91000001000191","uf":"SP","municipioIbge":"3550308"},"itens":[],"nfse":{"vServ":"50"}}', 'teste-1');
insert into public.analise (id, escritorio_id, cliente_id, nota_id, resultado, versao_regras, versao_motor, versao_motor_chave,
  versao_leitor, entrada_hash, conferencias, itens) values
  ('aa000000-0000-4000-8000-000000000070', 'ea000000-0000-4000-8000-000000000070', 'ca000000-0000-4000-8000-000000000070', '2a000000-0000-4000-8000-000000000070',
   'com_pendencia', '1.0.0', '{}', 'k', '2.0.0', repeat('a', 64), '{}', '[]');
insert into public.causa (id, escritorio_id, cliente_id, codigo, chave, severidade, pendencias_abertas, pendencias_total, notas_abertas) values
  ('ce000000-0000-4000-8000-000000000070', 'ea000000-0000-4000-8000-000000000070', 'ca000000-0000-4000-8000-000000000070', 'classificacao_incompativel', 'k1', 'bloqueia', 1, 1, 1),
  ('cf000000-0000-4000-8000-000000000070', 'ea000000-0000-4000-8000-000000000070', 'ca000000-0000-4000-8000-000000000070', 'total_nao_fecha', 'k2', 'corrigir', 0, 1, 0);
insert into public.pendencia (id, escritorio_id, cliente_id, nota_id, causa_id, analise_id, primeira_analise_id, codigo, severidade, item, campo, impacto_centavos, dados, detectada_em) values
  ('b1000000-0000-4000-8000-000000000070', 'ea000000-0000-4000-8000-000000000070', 'ca000000-0000-4000-8000-000000000070', '2a000000-0000-4000-8000-000000000070',
   'ce000000-0000-4000-8000-000000000070', 'aa000000-0000-4000-8000-000000000070', 'aa000000-0000-4000-8000-000000000070', 'classificacao_incompativel', 'bloqueia', 1, 'cst', 162527, '{"ncm":"73181500"}', now() - interval '1 hour');
insert into public.whatsapp_escritorio (escritorio_id, instancia, situacao, resposta_automatica, canal_atendimento) values
  ('ea000000-0000-4000-8000-000000000070', 'inst-70', 'conectado', 'resposta', 'atendimento@aurora.test');

-- Aviso (006), isolamento: A não vê B, leitura não lê aviso.
insert into public.aviso (id, escritorio_id, cliente_id, contato_id, canal_pedido, assunto, texto, origem_texto, editado, id_requisicao) values
  ('a0000000-0000-4000-8000-000000000070', 'ea000000-0000-4000-8000-000000000070', 'ca000000-0000-4000-8000-000000000070', 'c1000000-0000-4000-8000-000000000070', 'whatsapp', 'Assunto', 'Texto', 'ia', false, 'req-1');
insert into public.aviso_item (aviso_id, causa_id, escritorio_id, codigo, notas_total) values
  ('a0000000-0000-4000-8000-000000000070', 'ce000000-0000-4000-8000-000000000070', 'ea000000-0000-4000-8000-000000000070', 'classificacao_incompativel', 1);

select is((select count(*)::int from pg_class c where c.relnamespace = 'public'::regnamespace and c.relrowsecurity and c.relname in ('aviso', 'aviso_item')), 2, 'as duas tabelas têm RLS ligada');
select is((select count(distinct p.polrelid)::int from pg_policy p where p.polrelid::regclass::text in ('aviso', 'aviso_item') and p.polcmd = 'r'), 2, 'as duas têm política de select');

set local request.jwt.claims = '{"sub":"a2000000-0000-4000-8000-000000000070","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.aviso), 1, 'analista lê o aviso do próprio escritório');
select is((select count(*)::int from public.aviso_item), 1, 'analista lê os itens');
reset role;

set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000070","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.aviso), 1, 'dono lê o aviso');
reset role;

set local request.jwt.claims = '{"sub":"a3000000-0000-4000-8000-000000000070","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.aviso), 0, 'leitura não lê aviso');
select is((select count(*)::int from public.aviso_item), 0, 'leitura não lê itens');
select is(public.listar_avisos(null, null, null, null, 1, 20) ->> 'total', '0', 'leitura recebe lista vazia');
select is(public.detalhe_do_aviso('a0000000-0000-4000-8000-000000000070'), null, 'leitura não vê o detalhe');
reset role;

set local request.jwt.claims = '{"sub":"a4000000-0000-4000-8000-000000000070","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.aviso), 0, 'o escritório B não vê o aviso do A');
select is((select count(*)::int from public.aviso_item), 0, 'nem os itens');
select is(public.detalhe_do_aviso('a0000000-0000-4000-8000-000000000070'), null, 'nem o detalhe');
select is(public.contexto_do_aviso('ca000000-0000-4000-8000-000000000070', 'c1000000-0000-4000-8000-000000000070', '[{"causaId":"ce000000-0000-4000-8000-000000000070"}]'), null, 'nem o contexto do cliente do A');
reset role;

select * from finish();
rollback;
