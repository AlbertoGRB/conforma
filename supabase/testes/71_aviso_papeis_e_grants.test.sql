begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000071', 'authenticated', 'authenticated', 'dono@teste.local', now(), '{}'),
  ('00000000-0000-0000-0000-000000000000', 'a2000000-0000-4000-8000-000000000071', 'authenticated', 'authenticated', 'analista@teste.local', now(), '{}'),
  ('00000000-0000-0000-0000-000000000000', 'a3000000-0000-4000-8000-000000000071', 'authenticated', 'authenticated', 'leitura@teste.local', now(), '{}'),
  ('00000000-0000-0000-0000-000000000000', 'a4000000-0000-4000-8000-000000000071', 'authenticated', 'authenticated', 'outro@teste.local', now(), '{}');
insert into public.escritorio (id, cnpj, nome) values
  ('ea000000-0000-4000-8000-000000000071', '91000001000191', 'Escritorio A'),
  ('eb000000-0000-4000-8000-000000000071', '91000002000136', 'Escritorio B');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000071', 'a1000000-0000-4000-8000-000000000071', 'dono', 'Dono'),
  ('ea000000-0000-4000-8000-000000000071', 'a2000000-0000-4000-8000-000000000071', 'analista', 'Analista'),
  ('ea000000-0000-4000-8000-000000000071', 'a3000000-0000-4000-8000-000000000071', 'leitura', 'Leitura'),
  ('eb000000-0000-4000-8000-000000000071', 'a4000000-0000-4000-8000-000000000071', 'dono', 'Outro');
insert into public.cliente (id, escritorio_id, cnpj, razao_social, origem) values
  ('ca000000-0000-4000-8000-000000000071', 'ea000000-0000-4000-8000-000000000071', '91000003000180', 'Cliente A', 'manual'),
  ('cb000000-0000-4000-8000-000000000071', 'eb000000-0000-4000-8000-000000000071', '91000004000125', 'Cliente B', 'manual');
insert into public.contato_cliente (id, escritorio_id, cliente_id, nome, telefone, email, recebe_avisos) values
  ('c1000000-0000-4000-8000-000000000071', 'ea000000-0000-4000-8000-000000000071', 'ca000000-0000-4000-8000-000000000071', 'Contato Fficticio', '+5511900000000', 'contato@cliente.test', true),
  ('c2000000-0000-4000-8000-000000000071', 'ea000000-0000-4000-8000-000000000071', 'ca000000-0000-4000-8000-000000000071', 'Contato Mudo', null, null, true),
  ('c3000000-0000-4000-8000-000000000071', 'ea000000-0000-4000-8000-000000000071', 'ca000000-0000-4000-8000-000000000071', 'Contato Sem Aviso', null, 'sem@cliente.test', false);
insert into public.nota (id, escritorio_id, cliente_id, chave, modelo, numero, emitida_em, competencia,
  situacao, assinatura, valor_total, caminho_xml, lida, versao_leitor) values
  ('2a000000-0000-4000-8000-000000000071', 'ea000000-0000-4000-8000-000000000071', 'ca000000-0000-4000-8000-000000000071',
   '35261191000003000180550010000000701000000011', 'nfe', '18204', '2026-11-05T10:00:00-03:00', '2026-11-01', 'lida', 'valida', 100.00, 'a.xml',
   '{"ambiente":"producao","emitente":{"cnpj":"91000003000180","razaoSocial":"Emitente Ficticio","uf":"MG","municipioIbge":"3127107","simples":false},
     "destinatario":{"tipo":"cpf","cnpj":null,"uf":"SP","municipioIbge":"3550308"},
     "itens":[{"n":1,"ncm":"73181500","nbs":null,"cfop":"5102","descricao":"Parafuso ficticio","quantidade":"10","unidade":"CX","cst":"000","cClassTrib":"000001","componentes":{"vProd":"100"}}]}', 'teste-1'),
  ('2b000000-0000-4000-8000-000000000071', 'ea000000-0000-4000-8000-000000000071', 'ca000000-0000-4000-8000-000000000071',
   '35261191000003000180550010000000711000000012', 'nfse', '77', '2026-11-06T10:00:00-03:00', '2026-11-01', 'lida', 'valida', 50.00, null,
   '{"ambiente":"producao","emitente":{"cnpj":"91000003000180","razaoSocial":"Emitente Ficticio","uf":"MG","municipioIbge":"3127107"},
     "destinatario":{"tipo":"cnpj","cnpj":"91000001000191","uf":"SP","municipioIbge":"3550308"},"itens":[],"nfse":{"vServ":"50"}}', 'teste-1');
insert into public.analise (id, escritorio_id, cliente_id, nota_id, resultado, versao_regras, versao_motor, versao_motor_chave,
  versao_leitor, entrada_hash, conferencias, itens) values
  ('aa000000-0000-4000-8000-000000000071', 'ea000000-0000-4000-8000-000000000071', 'ca000000-0000-4000-8000-000000000071', '2a000000-0000-4000-8000-000000000071',
   'com_pendencia', '1.0.0', '{}', 'k', '2.0.0', repeat('a', 64), '{}', '[]');
insert into public.causa (id, escritorio_id, cliente_id, codigo, chave, severidade, pendencias_abertas, pendencias_total, notas_abertas) values
  ('ce000000-0000-4000-8000-000000000071', 'ea000000-0000-4000-8000-000000000071', 'ca000000-0000-4000-8000-000000000071', 'classificacao_incompativel', 'k1', 'bloqueia', 1, 1, 1),
  ('cf000000-0000-4000-8000-000000000071', 'ea000000-0000-4000-8000-000000000071', 'ca000000-0000-4000-8000-000000000071', 'total_nao_fecha', 'k2', 'corrigir', 0, 1, 0);
insert into public.pendencia (id, escritorio_id, cliente_id, nota_id, causa_id, analise_id, primeira_analise_id, codigo, severidade, item, campo, impacto_centavos, dados, detectada_em) values
  ('b1000000-0000-4000-8000-000000000071', 'ea000000-0000-4000-8000-000000000071', 'ca000000-0000-4000-8000-000000000071', '2a000000-0000-4000-8000-000000000071',
   'ce000000-0000-4000-8000-000000000071', 'aa000000-0000-4000-8000-000000000071', 'aa000000-0000-4000-8000-000000000071', 'classificacao_incompativel', 'bloqueia', 1, 'cst', 162527, '{"ncm":"73181500"}', now() - interval '1 hour');
insert into public.whatsapp_escritorio (escritorio_id, instancia, situacao, resposta_automatica, canal_atendimento) values
  ('ea000000-0000-4000-8000-000000000071', 'inst-71', 'conectado', 'resposta', 'atendimento@aurora.test');

-- Aviso (006), papéis e grants: nenhuma escrita direta, texto fora do select, funções do worker fechadas.
insert into public.aviso (id, escritorio_id, cliente_id, contato_id, canal_pedido, assunto, texto, origem_texto, editado, id_requisicao) values
  ('a0000000-0000-4000-8000-000000000071', 'ea000000-0000-4000-8000-000000000071', 'ca000000-0000-4000-8000-000000000071', 'c1000000-0000-4000-8000-000000000071', 'whatsapp', 'Assunto', 'Texto', 'ia', false, 'req-1');

select is((select count(*)::int from unnest(array['aviso', 'aviso_item']) t
  where has_any_column_privilege('authenticated', ('public.' || t)::regclass, 'insert, update')
     or has_table_privilege('authenticated', ('public.' || t)::regclass, 'delete, truncate')), 0, 'authenticated não escreve');
select is((select count(*)::int from unnest(array['aviso', 'aviso_item']) t
  where has_any_column_privilege('anon', ('public.' || t)::regclass, 'select, insert, update')), 0, 'anon não alcança');
select is(has_column_privilege('authenticated', 'public.aviso', 'texto', 'select'), false, 'aviso.texto fica fora do select');
select is(has_column_privilege('authenticated', 'public.aviso', 'assunto', 'select'), true, 'aviso.assunto sai no select');

select is(array(select p.proname::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname in ('dados_da_nota', 'registrar_cpf_exibido', 'contexto_do_aviso', 'avisadas_recentemente', 'criar_aviso', 'listar_avisos', 'detalhe_do_aviso')
    and obj_description(p.oid, 'pg_proc') like 'rpc: %' order by 1),
  array['avisadas_recentemente', 'contexto_do_aviso', 'criar_aviso', 'dados_da_nota', 'detalhe_do_aviso', 'listar_avisos', 'registrar_cpf_exibido'],
  'as sete funções da pessoa levam rpc:');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname in ('dados_da_nota', 'registrar_cpf_exibido', 'contexto_do_aviso', 'avisadas_recentemente', 'criar_aviso', 'listar_avisos', 'detalhe_do_aviso')
    and (not p.prosecdef or not coalesce(p.proconfig, '{}') @> array['search_path=""'])), 0, 'todas são security definer com search_path vazio');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname in ('dados_da_nota', 'registrar_cpf_exibido', 'contexto_do_aviso', 'avisadas_recentemente', 'criar_aviso', 'listar_avisos', 'detalhe_do_aviso')
    and (has_function_privilege('anon', p.oid, 'execute') or not has_function_privilege('authenticated', p.oid, 'execute'))), 0, 'authenticated executa e anon não');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname in ('contexto_do_envio_do_aviso', 'mensagem_do_aviso', 'ligar_aviso_a_mensagem', 'marcar_aviso_falhou', 'avisos_sem_mensagem')
    and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute') or not has_function_privilege('service_role', p.oid, 'execute'))), 0, 'as cinco do worker são só do service_role');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'privado' and p.proname in ('dados_da_nota', 'criar_aviso', 'listar_avisos', 'detalhe_do_aviso', 'contexto_do_aviso')
    and has_function_privilege('authenticated', p.oid, 'execute')), 0, 'as de privado não abrem para authenticated');

set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000071","role":"authenticated"}';
set local role authenticated;
select throws_ok($$select texto from public.aviso$$, '42501', null, 'dono não lê o texto direto');
select throws_ok($$update public.aviso set editado = true$$, '42501', null, 'dono não altera aviso');
select throws_ok($$delete from public.aviso$$, '42501', null, 'dono não apaga aviso');
select throws_ok($$select public.ligar_aviso_a_mensagem('a0000000-0000-4000-8000-000000000071', gen_random_uuid())$$, '42501', null, 'dono não chama a função do worker');
reset role;

select * from finish();
rollback;
