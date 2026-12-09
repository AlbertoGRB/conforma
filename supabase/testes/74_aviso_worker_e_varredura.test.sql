begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000074', 'authenticated', 'authenticated', 'dono@teste.local', now(), '{}'),
  ('00000000-0000-0000-0000-000000000000', 'a2000000-0000-4000-8000-000000000074', 'authenticated', 'authenticated', 'analista@teste.local', now(), '{}'),
  ('00000000-0000-0000-0000-000000000000', 'a3000000-0000-4000-8000-000000000074', 'authenticated', 'authenticated', 'leitura@teste.local', now(), '{}'),
  ('00000000-0000-0000-0000-000000000000', 'a4000000-0000-4000-8000-000000000074', 'authenticated', 'authenticated', 'outro@teste.local', now(), '{}');
insert into public.escritorio (id, cnpj, nome) values
  ('ea000000-0000-4000-8000-000000000074', '91000001000191', 'Escritorio A'),
  ('eb000000-0000-4000-8000-000000000074', '91000002000136', 'Escritorio B');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000074', 'a1000000-0000-4000-8000-000000000074', 'dono', 'Dono'),
  ('ea000000-0000-4000-8000-000000000074', 'a2000000-0000-4000-8000-000000000074', 'analista', 'Analista'),
  ('ea000000-0000-4000-8000-000000000074', 'a3000000-0000-4000-8000-000000000074', 'leitura', 'Leitura'),
  ('eb000000-0000-4000-8000-000000000074', 'a4000000-0000-4000-8000-000000000074', 'dono', 'Outro');
insert into public.cliente (id, escritorio_id, cnpj, razao_social, origem) values
  ('ca000000-0000-4000-8000-000000000074', 'ea000000-0000-4000-8000-000000000074', '91000003000180', 'Cliente A', 'manual'),
  ('cb000000-0000-4000-8000-000000000074', 'eb000000-0000-4000-8000-000000000074', '91000004000125', 'Cliente B', 'manual');
insert into public.contato_cliente (id, escritorio_id, cliente_id, nome, telefone, email, recebe_avisos) values
  ('c1000000-0000-4000-8000-000000000074', 'ea000000-0000-4000-8000-000000000074', 'ca000000-0000-4000-8000-000000000074', 'Contato Fficticio', '+5511900000000', 'contato@cliente.test', true),
  ('c2000000-0000-4000-8000-000000000074', 'ea000000-0000-4000-8000-000000000074', 'ca000000-0000-4000-8000-000000000074', 'Contato Mudo', null, null, true),
  ('c3000000-0000-4000-8000-000000000074', 'ea000000-0000-4000-8000-000000000074', 'ca000000-0000-4000-8000-000000000074', 'Contato Sem Aviso', null, 'sem@cliente.test', false);
insert into public.nota (id, escritorio_id, cliente_id, chave, modelo, numero, emitida_em, competencia,
  situacao, assinatura, valor_total, caminho_xml, lida, versao_leitor) values
  ('2a000000-0000-4000-8000-000000000074', 'ea000000-0000-4000-8000-000000000074', 'ca000000-0000-4000-8000-000000000074',
   '35261191000003000180550010000000701000000011', 'nfe', '18204', '2026-11-05T10:00:00-03:00', '2026-11-01', 'lida', 'valida', 100.00, 'a.xml',
   '{"ambiente":"producao","emitente":{"cnpj":"91000003000180","razaoSocial":"Emitente Ficticio","uf":"MG","municipioIbge":"3127107","simples":false},
     "destinatario":{"tipo":"cpf","cnpj":null,"uf":"SP","municipioIbge":"3550308"},
     "itens":[{"n":1,"ncm":"73181500","nbs":null,"cfop":"5102","descricao":"Parafuso ficticio","quantidade":"10","unidade":"CX","cst":"000","cClassTrib":"000001","componentes":{"vProd":"100"}}]}', 'teste-1'),
  ('2b000000-0000-4000-8000-000000000074', 'ea000000-0000-4000-8000-000000000074', 'ca000000-0000-4000-8000-000000000074',
   '35261191000003000180550010000000711000000012', 'nfse', '77', '2026-11-06T10:00:00-03:00', '2026-11-01', 'lida', 'valida', 50.00, null,
   '{"ambiente":"producao","emitente":{"cnpj":"91000003000180","razaoSocial":"Emitente Ficticio","uf":"MG","municipioIbge":"3127107"},
     "destinatario":{"tipo":"cnpj","cnpj":"91000001000191","uf":"SP","municipioIbge":"3550308"},"itens":[],"nfse":{"vServ":"50"}}', 'teste-1');
insert into public.analise (id, escritorio_id, cliente_id, nota_id, resultado, versao_regras, versao_motor, versao_motor_chave,
  versao_leitor, entrada_hash, conferencias, itens) values
  ('aa000000-0000-4000-8000-000000000074', 'ea000000-0000-4000-8000-000000000074', 'ca000000-0000-4000-8000-000000000074', '2a000000-0000-4000-8000-000000000074',
   'com_pendencia', '1.0.0', '{}', 'k', '2.0.0', repeat('a', 64), '{}', '[]');
insert into public.causa (id, escritorio_id, cliente_id, codigo, chave, severidade, pendencias_abertas, pendencias_total, notas_abertas) values
  ('ce000000-0000-4000-8000-000000000074', 'ea000000-0000-4000-8000-000000000074', 'ca000000-0000-4000-8000-000000000074', 'classificacao_incompativel', 'k1', 'bloqueia', 1, 1, 1),
  ('cf000000-0000-4000-8000-000000000074', 'ea000000-0000-4000-8000-000000000074', 'ca000000-0000-4000-8000-000000000074', 'total_nao_fecha', 'k2', 'corrigir', 0, 1, 0);
insert into public.pendencia (id, escritorio_id, cliente_id, nota_id, causa_id, analise_id, primeira_analise_id, codigo, severidade, item, campo, impacto_centavos, dados, detectada_em) values
  ('b1000000-0000-4000-8000-000000000074', 'ea000000-0000-4000-8000-000000000074', 'ca000000-0000-4000-8000-000000000074', '2a000000-0000-4000-8000-000000000074',
   'ce000000-0000-4000-8000-000000000074', 'aa000000-0000-4000-8000-000000000074', 'aa000000-0000-4000-8000-000000000074', 'classificacao_incompativel', 'bloqueia', 1, 'cst', 162527, '{"ncm":"73181500"}', now() - interval '1 hour');
insert into public.whatsapp_escritorio (escritorio_id, instancia, situacao, resposta_automatica, canal_atendimento) values
  ('ea000000-0000-4000-8000-000000000074', 'inst-74', 'conectado', 'resposta', 'atendimento@aurora.test');

-- Aviso (006), worker e varredura: ligar à mensagem apaga o texto, falha apaga o texto, varredura por idade.
insert into public.aviso (id, escritorio_id, cliente_id, contato_id, canal_pedido, assunto, texto, origem_texto, editado, id_requisicao, criado_em) values
  ('a1000000-0000-4000-8000-000000000074', 'ea000000-0000-4000-8000-000000000074', 'ca000000-0000-4000-8000-000000000074', 'c1000000-0000-4000-8000-000000000074', 'whatsapp', 'Assunto', 'Texto 1', 'ia', false, 'w-1', now()),
  ('a2000000-0000-4000-8000-000000000074', 'ea000000-0000-4000-8000-000000000074', 'ca000000-0000-4000-8000-000000000074', 'c1000000-0000-4000-8000-000000000074', 'email', 'Assunto', 'Texto 2', 'reserva', true, 'w-2', now() - interval '5 minutes'),
  ('a3000000-0000-4000-8000-000000000074', 'ea000000-0000-4000-8000-000000000074', 'ca000000-0000-4000-8000-000000000074', 'c1000000-0000-4000-8000-000000000074', 'email', 'Assunto', 'Texto 3', 'ia', false, 'w-3', now() - interval '2 days');
insert into public.mensagem (id, escritorio_id, tipo, canal, contato_id, destino_mascarado, destino_hash, chave_deduplicacao, assunto, texto) values
  ('d1000000-0000-4000-8000-000000000074', 'ea000000-0000-4000-8000-000000000074', 'aviso_cliente', 'whatsapp', 'c1000000-0000-4000-8000-000000000074', '+55 11 9****-0000', repeat('b', 64), 'aviso:a1000000-0000-4000-8000-000000000074', 'Assunto', 'Texto 1');

select is(public.contexto_do_envio_do_aviso('a1000000-0000-4000-8000-000000000074') ->> 'texto', 'Texto 1', 'o worker lê o texto');
select is(public.contexto_do_envio_do_aviso(gen_random_uuid()), null, 'aviso inexistente devolve nulo');
select is(public.mensagem_do_aviso('a1000000-0000-4000-8000-000000000074'), 'd1000000-0000-4000-8000-000000000074'::uuid, 'acha a mensagem pela chave aviso:id');
select is(public.mensagem_do_aviso('a2000000-0000-4000-8000-000000000074'), null, 'sem mensagem devolve nulo');

select is(public.ligar_aviso_a_mensagem('a1000000-0000-4000-8000-000000000074', 'd1000000-0000-4000-8000-000000000074'), true, 'liga o aviso à mensagem');
select is((select situacao::text from public.aviso where id = 'a1000000-0000-4000-8000-000000000074'), 'enfileirado', 'fica enfileirado');
select is((select texto from public.aviso where id = 'a1000000-0000-4000-8000-000000000074'), null, 'e o texto do aviso é apagado');
select is(public.ligar_aviso_a_mensagem('a1000000-0000-4000-8000-000000000074', 'd1000000-0000-4000-8000-000000000074'), true, 'ligar de novo é idempotente');
select is(public.ligar_aviso_a_mensagem('a2000000-0000-4000-8000-000000000074', gen_random_uuid()), false, 'mensagem que não existe não liga');

select is((select count(*)::int from public.avisos_sem_mensagem(100)), 2, 'a varredura acha os pedidos com mais de 2 minutos');
select is((select aviso_id from public.avisos_sem_mensagem(100) limit 1), 'a3000000-0000-4000-8000-000000000074'::uuid, 'o mais antigo primeiro');
select is((select count(*)::int from public.avisos_sem_mensagem(1)), 1, 'respeita o limite');

select is(public.marcar_aviso_falhou('a3000000-0000-4000-8000-000000000074', 'nao_enfileirado'), true, 'marca falhou');
select is((select texto from public.aviso where id = 'a3000000-0000-4000-8000-000000000074'), null, 'e apaga o texto');
select is((select motivo_falha from public.aviso where id = 'a3000000-0000-4000-8000-000000000074'), 'nao_enfileirado', 'com o motivo');
select is(public.marcar_aviso_falhou('a1000000-0000-4000-8000-000000000074', 'x'), false, 'aviso já enfileirado não vira falhou');
select throws_ok($$update public.aviso set motivo_falha = 'Texto Livre com Nome' where id = 'a2000000-0000-4000-8000-000000000074'$$, '23514', null, 'o motivo da falha é só código curto');
select is((select count(*)::int from public.avisos_sem_mensagem(100)), 1, 'sobra só o de 5 minutos');
select is((select count(*)::int from cron.job where jobname = 'varrer-avisos'), 1, 'a rotina existe');
select is((select count(*)::int from cron.job where jobname = 'varrer-avisos' and active), 0, 'e nasce desligada');

select * from finish();
rollback;
