begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- O Supabase local é dividido com o e2e e com quem está testando, e as contagens daqui olham o banco
-- inteiro: a prova começa sem os escritórios que já estão lá. A transação desfaz tudo no fim.
truncate public.escritorio cascade;

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000072', 'authenticated', 'authenticated', 'dono@teste.local', now(), '{}'),
  ('00000000-0000-0000-0000-000000000000', 'a2000000-0000-4000-8000-000000000072', 'authenticated', 'authenticated', 'analista@teste.local', now(), '{}'),
  ('00000000-0000-0000-0000-000000000000', 'a3000000-0000-4000-8000-000000000072', 'authenticated', 'authenticated', 'leitura@teste.local', now(), '{}'),
  ('00000000-0000-0000-0000-000000000000', 'a4000000-0000-4000-8000-000000000072', 'authenticated', 'authenticated', 'outro@teste.local', now(), '{}');
insert into public.escritorio (id, cnpj, nome) values
  ('ea000000-0000-4000-8000-000000000072', '91000001000191', 'Escritorio A'),
  ('eb000000-0000-4000-8000-000000000072', '91000002000136', 'Escritorio B');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000072', 'a1000000-0000-4000-8000-000000000072', 'dono', 'Dono'),
  ('ea000000-0000-4000-8000-000000000072', 'a2000000-0000-4000-8000-000000000072', 'analista', 'Analista'),
  ('ea000000-0000-4000-8000-000000000072', 'a3000000-0000-4000-8000-000000000072', 'leitura', 'Leitura'),
  ('eb000000-0000-4000-8000-000000000072', 'a4000000-0000-4000-8000-000000000072', 'dono', 'Outro');
insert into public.cliente (id, escritorio_id, cnpj, razao_social, origem) values
  ('ca000000-0000-4000-8000-000000000072', 'ea000000-0000-4000-8000-000000000072', '91000003000180', 'Cliente A', 'manual'),
  ('cb000000-0000-4000-8000-000000000072', 'eb000000-0000-4000-8000-000000000072', '91000004000125', 'Cliente B', 'manual');
insert into public.contato_cliente (id, escritorio_id, cliente_id, nome, telefone, email, recebe_avisos) values
  ('c1000000-0000-4000-8000-000000000072', 'ea000000-0000-4000-8000-000000000072', 'ca000000-0000-4000-8000-000000000072', 'Contato Fficticio', '+5511900000000', 'contato@cliente.test', true),
  ('c2000000-0000-4000-8000-000000000072', 'ea000000-0000-4000-8000-000000000072', 'ca000000-0000-4000-8000-000000000072', 'Contato Mudo', null, null, true),
  ('c3000000-0000-4000-8000-000000000072', 'ea000000-0000-4000-8000-000000000072', 'ca000000-0000-4000-8000-000000000072', 'Contato Sem Aviso', null, 'sem@cliente.test', false);
insert into public.nota (id, escritorio_id, cliente_id, chave, modelo, numero, emitida_em, competencia,
  situacao, assinatura, valor_total, caminho_xml, lida, versao_leitor) values
  ('2a000000-0000-4000-8000-000000000072', 'ea000000-0000-4000-8000-000000000072', 'ca000000-0000-4000-8000-000000000072',
   '35261191000003000180550010000000701000000011', 'nfe', '18204', '2026-11-05T10:00:00-03:00', '2026-11-01', 'lida', 'valida', 100.00, 'a.xml',
   '{"ambiente":"producao","emitente":{"cnpj":"91000003000180","razaoSocial":"Emitente Ficticio","uf":"MG","municipioIbge":"3127107","simples":false},
     "destinatario":{"tipo":"cpf","cnpj":null,"uf":"SP","municipioIbge":"3550308"},
     "itens":[{"n":1,"ncm":"73181500","nbs":null,"cfop":"5102","descricao":"Parafuso ficticio","quantidade":"10","unidade":"CX","cst":"000","cClassTrib":"000001","componentes":{"vProd":"100"}}]}', 'teste-1'),
  ('2b000000-0000-4000-8000-000000000072', 'ea000000-0000-4000-8000-000000000072', 'ca000000-0000-4000-8000-000000000072',
   '35261191000003000180550010000000711000000012', 'nfse', '77', '2026-11-06T10:00:00-03:00', '2026-11-01', 'lida', 'valida', 50.00, null,
   '{"ambiente":"producao","emitente":{"cnpj":"91000003000180","razaoSocial":"Emitente Ficticio","uf":"MG","municipioIbge":"3127107"},
     "destinatario":{"tipo":"cnpj","cnpj":"91000001000191","uf":"SP","municipioIbge":"3550308"},"itens":[],"nfse":{"vServ":"50"}}', 'teste-1');
insert into public.analise (id, escritorio_id, cliente_id, nota_id, resultado, versao_regras, versao_motor, versao_motor_chave,
  versao_leitor, entrada_hash, conferencias, itens) values
  ('aa000000-0000-4000-8000-000000000072', 'ea000000-0000-4000-8000-000000000072', 'ca000000-0000-4000-8000-000000000072', '2a000000-0000-4000-8000-000000000072',
   'com_pendencia', '1.0.0', '{}', 'k', '2.0.0', repeat('a', 64), '{}', '[]');
insert into public.causa (id, escritorio_id, cliente_id, codigo, chave, severidade, pendencias_abertas, pendencias_total, notas_abertas) values
  ('ce000000-0000-4000-8000-000000000072', 'ea000000-0000-4000-8000-000000000072', 'ca000000-0000-4000-8000-000000000072', 'classificacao_incompativel', 'k1', 'bloqueia', 1, 1, 1),
  ('cf000000-0000-4000-8000-000000000072', 'ea000000-0000-4000-8000-000000000072', 'ca000000-0000-4000-8000-000000000072', 'total_nao_fecha', 'k2', 'corrigir', 0, 1, 0);
insert into public.pendencia (id, escritorio_id, cliente_id, nota_id, causa_id, analise_id, primeira_analise_id, codigo, severidade, item, campo, impacto_centavos, dados, detectada_em) values
  ('b1000000-0000-4000-8000-000000000072', 'ea000000-0000-4000-8000-000000000072', 'ca000000-0000-4000-8000-000000000072', '2a000000-0000-4000-8000-000000000072',
   'ce000000-0000-4000-8000-000000000072', 'aa000000-0000-4000-8000-000000000072', 'aa000000-0000-4000-8000-000000000072', 'classificacao_incompativel', 'bloqueia', 1, 'cst', 162527, '{"ncm":"73181500"}', now() - interval '1 hour');
insert into public.whatsapp_escritorio (escritorio_id, instancia, situacao, resposta_automatica, canal_atendimento) values
  ('ea000000-0000-4000-8000-000000000072', 'inst-72', 'conectado', 'resposta', 'atendimento@aurora.test');

-- Aviso (006), criar: idempotência, recusas, fila na mesma transação, trilha sem texto nem nome.
set local request.jwt.claims = '{"sub":"a2000000-0000-4000-8000-000000000072","role":"authenticated"}';
set local role authenticated;

select is(public.contexto_do_aviso('ca000000-0000-4000-8000-000000000072', 'c1000000-0000-4000-8000-000000000072', '[{"causaId":"ce000000-0000-4000-8000-000000000072"}]') #>> '{itens,0,notasTotal}', '1', 'contexto traz a nota da causa');
select is(public.contexto_do_aviso('ca000000-0000-4000-8000-000000000072', 'c1000000-0000-4000-8000-000000000072', '[{"causaId":"ce000000-0000-4000-8000-000000000072"}]') #>> '{itens,0,valorEmJogo}', '1625.27', 'e o valor em jogo em reais');
select is(public.contexto_do_aviso('ca000000-0000-4000-8000-000000000072', 'c1000000-0000-4000-8000-000000000072', '[{"causaId":"ce000000-0000-4000-8000-000000000072"}]') #>> '{itens,0,descricao}', 'Parafuso ficticio', 'e a descrição da NF-e');
select is(public.contexto_do_aviso('ca000000-0000-4000-8000-000000000072', 'c1000000-0000-4000-8000-000000000072', '[{"causaId":"ce000000-0000-4000-8000-000000000072"}]') #>> '{whatsapp,canalDeAtendimento}', 'atendimento@aurora.test', 'e o canal de atendimento');
select is(public.contexto_do_aviso('ca000000-0000-4000-8000-000000000072', 'c1000000-0000-4000-8000-000000000072', '[{"causaId":"ce000000-0000-4000-8000-000000000072","notaIds":["2a000000-0000-4000-8000-000000000072"]}]') #>> '{itens,0,pendenciasAbertas}', '1', 'filtro por nota');
select is(public.contexto_do_aviso('ca000000-0000-4000-8000-000000000072', 'c1000000-0000-4000-8000-000000000072', '[{"causaId":"ce000000-0000-4000-8000-000000000072","notaIds":["2b000000-0000-4000-8000-000000000072"]}]') #>> '{itens,0,pendenciasAbertas}', '0', 'nota sem pendência da causa não conta');
select is(public.avisadas_recentemente('c1000000-0000-4000-8000-000000000072', '[{"causaId":"ce000000-0000-4000-8000-000000000072"}]'), 0, 'nada avisado ainda');

create temp table r (id uuid);
grant all on r to authenticated;
insert into r select public.criar_aviso('ca000000-0000-4000-8000-000000000072', 'c1000000-0000-4000-8000-000000000072', 'whatsapp', 'Assunto', 'Texto do aviso', 'ia', false, 'modelo-x', null,
  '[{"causaId":"ce000000-0000-4000-8000-000000000072"}]', 'req-72');
select isnt((select id from r), null, 'cria o aviso');
select is(public.criar_aviso('ca000000-0000-4000-8000-000000000072', 'c1000000-0000-4000-8000-000000000072', 'whatsapp', 'Assunto', 'Texto do aviso', 'ia', false, 'modelo-x', null,
  '[{"causaId":"ce000000-0000-4000-8000-000000000072"}]', 'req-72'), (select id from r), 'a mesma requisição devolve o mesmo aviso');
select is(public.avisadas_recentemente('c1000000-0000-4000-8000-000000000072', '[{"causaId":"ce000000-0000-4000-8000-000000000072"}]'), 1, 'agora há uma pendência avisada hoje');
select is(public.detalhe_do_aviso((select id from r)) ->> 'texto', 'Texto do aviso', 'o detalhe traz o texto enquanto é pedido');
select is(public.detalhe_do_aviso((select id from r)) ->> 'situacao', 'pedido', 'situação pedido');
select is(public.listar_avisos(null, 'ce000000-0000-4000-8000-000000000072', null, null, 1, 20) ->> 'total', '1', 'lista por causa');
select is(public.listar_avisos(null, null, '2a000000-0000-4000-8000-000000000072', null, 1, 20) ->> 'total', '1', 'lista por nota');
select is(public.listar_avisos(null, null, null, 'entregue', 1, 20) ->> 'total', '0', 'lista por situação');

-- recusas: nada é gravado nem enfileirado
select throws_ok($$select public.criar_aviso('ca000000-0000-4000-8000-000000000072', 'c3000000-0000-4000-8000-000000000072', 'email', 'A', 'T', 'ia', false, null, null, '[{"causaId":"ce000000-0000-4000-8000-000000000072"}]', 'req-a')$$, 'P0001', 'contato_nao_recebe_avisos', 'contato que não recebe avisos');
select throws_ok($$select public.criar_aviso('ca000000-0000-4000-8000-000000000072', 'c2000000-0000-4000-8000-000000000072', 'email', 'A', 'T', 'ia', false, null, null, '[{"causaId":"ce000000-0000-4000-8000-000000000072"}]', 'req-b')$$, 'P0001', 'contato_sem_canal', 'contato sem canal');
select throws_ok($$select public.criar_aviso('ca000000-0000-4000-8000-000000000072', 'c1000000-0000-4000-8000-000000000072', 'email', 'A', 'T', 'ia', false, null, null, '[{"causaId":"cf000000-0000-4000-8000-000000000072"}]', 'req-c')$$, 'P0001', 'nada_para_avisar', 'causa sem pendência aberta');
select is(public.criar_aviso('ca000000-0000-4000-8000-000000000072', 'c1000000-0000-4000-8000-000000000072', 'email', 'A', 'T', 'ia', false, null, null, '[{"causaId":"ce000000-0000-4000-8000-000000000072"}]', 'req-d') is not null, true, 'controle: requisição nova passa');
select throws_ok($$select public.criar_aviso('ca000000-0000-4000-8000-000000000072', 'c1000000-0000-4000-8000-000000000072', 'email', 'A', 'T', 'ia', false, null, null, '[{"causaId":"ce000000-0000-4000-8000-000000000072"},{"causaId":"ce000000-0000-4000-8000-000000000072"}]', 'req-e')$$, '22023', 'itens_invalidos', 'causa repetida');
select is(public.criar_aviso('cb000000-0000-4000-8000-000000000072', 'c1000000-0000-4000-8000-000000000072', 'email', 'A', 'T', 'ia', false, null, null, '[{"causaId":"ce000000-0000-4000-8000-000000000072"}]', 'req-f'), null, 'cliente de outro escritório devolve nulo');
reset role;

set local request.jwt.claims = '{"sub":"a3000000-0000-4000-8000-000000000072","role":"authenticated"}';
set local role authenticated;
select is(public.criar_aviso('ca000000-0000-4000-8000-000000000072', 'c1000000-0000-4000-8000-000000000072', 'email', 'A', 'T', 'ia', false, null, null, '[{"causaId":"ce000000-0000-4000-8000-000000000072"}]', 'req-g'), null, 'leitura não avisa');
reset role;

select is((select count(*)::int from public.aviso), 2, 'só dois avisos gravados (as recusas não gravaram)');
select is((select count(*)::int from pgmq.q_avisos), 2, 'e dois na fila');
select is((select message ->> 'idRequisicao' from pgmq.q_avisos order by msg_id limit 1), 'req-72', 'a mensagem leva a requisição');
select is((select count(*)::int from public.evento_auditoria where acao = 'aviso.pedido'), 2, 'trilha aviso.pedido');
select is((select count(*)::int from public.evento_auditoria where acao = 'aviso.pedido'
  and (detalhes::text like '%Texto%' or detalhes::text like '%Contato%' or detalhes::text like '%Assunto%')), 0, 'a trilha não tem texto nem nome');

select * from finish();
rollback;
