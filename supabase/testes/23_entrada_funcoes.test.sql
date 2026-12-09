-- Entrada de notas: funções da pessoa e do servidor (apelido, XML na trilha, nota, cancelamento, lote, quarentena, retenção).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create schema testes;
grant usage on schema testes to anon, authenticated, service_role;
create function testes.afetadas(consulta text) returns int language plpgsql as $f$
declare n int;
begin execute consulta; get diagnostics n = row_count; return n; end;
$f$;
grant execute on function testes.afetadas(text) to anon, authenticated, service_role;

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'dono-a@teste.local', now(), '{"nome":"Dono A"}'),
  ('00000000-0000-0000-0000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'analista-a@teste.local', now(), '{"nome":"Analista A"}'),
  ('00000000-0000-0000-0000-000000000000', 'a3000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'leitura-a@teste.local', now(), '{"nome":"Leitura A"}'),
  ('00000000-0000-0000-0000-000000000000', 'b1000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'dono-b@teste.local', now(), '{"nome":"Dono B"}'),
  ('00000000-0000-0000-0000-000000000000', 'f1000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'forasteiro@teste.local', now(), '{"nome":"Forasteiro"}');
insert into public.escritorio (id, cnpj, nome) values
  ('ea000000-0000-4000-8000-000000000001', '91000001000191', 'Contábil Ação & Cia'),
  ('eb000000-0000-4000-8000-000000000001', '91000002000136', 'Escritorio B');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'dono', 'Dono A'),
  ('ea000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'analista', 'Analista A'),
  ('ea000000-0000-4000-8000-000000000001', 'a3000000-0000-4000-8000-000000000001', 'leitura', 'Leitura A'),
  ('eb000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', 'dono', 'Dono B');
insert into public.cliente (id, escritorio_id, cnpj, razao_social, origem) values
  ('ca000000-0000-4000-8000-000000000001', 'ea000000-0000-4000-8000-000000000001', '91000003000180', 'Cliente A', 'manual'),
  ('cb000000-0000-4000-8000-000000000001', 'eb000000-0000-4000-8000-000000000001', '91000004000125', 'Cliente B', 'manual');
insert into public.lote (id, escritorio_id, origem, situacao) values
  ('1a000000-0000-4000-8000-000000000001', 'ea000000-0000-4000-8000-000000000001', 'upload', 'concluido'),
  ('1b000000-0000-4000-8000-000000000001', 'eb000000-0000-4000-8000-000000000001', 'upload', 'concluido');
insert into public.nota (id, escritorio_id, cliente_id, lote_id, chave, modelo, numero, emitida_em, competencia,
  situacao, assinatura, valor_total, caminho_xml, lida, versao_leitor) values
  ('2a000000-0000-4000-8000-000000000001', 'ea000000-0000-4000-8000-000000000001', 'ca000000-0000-4000-8000-000000000001',
   '1a000000-0000-4000-8000-000000000001', '35261191000003000180550010000000011000000011', 'nfe', '1',
   '2026-11-05T10:00:00-03:00', '2026-11-01', 'lida', 'valida', 100.00, 'ea000000-0000-4000-8000-000000000001/a.xml', '{}', 'teste-1'),
  ('2b000000-0000-4000-8000-000000000001', 'eb000000-0000-4000-8000-000000000001', 'cb000000-0000-4000-8000-000000000001',
   '1b000000-0000-4000-8000-000000000001', '35261191000004000125550010000000011000000012', 'nfe', '1',
   '2026-11-05T10:00:00-03:00', '2026-11-01', 'lida', 'valida', 100.00, 'eb000000-0000-4000-8000-000000000001/b.xml', '{}', 'teste-1');
insert into public.quarentena (id, escritorio_id, lote_id, origem, motivo, nome_arquivo, caminho) values
  ('3a000000-0000-4000-8000-000000000001', 'ea000000-0000-4000-8000-000000000001', '1a000000-0000-4000-8000-000000000001', 'email', 'assinatura_invalida', 'a.xml', 'ea000000-0000-4000-8000-000000000001/q/a.xml'),
  ('3b000000-0000-4000-8000-000000000001', 'eb000000-0000-4000-8000-000000000001', '1b000000-0000-4000-8000-000000000001', 'email', 'assinatura_invalida', 'b.xml', 'eb000000-0000-4000-8000-000000000001/q/b.xml');
insert into public.link_envio (id, escritorio_id, cliente_id, token_hash, expira_em, criado_por) values
  ('4a000000-0000-4000-8000-000000000001', 'ea000000-0000-4000-8000-000000000001', 'ca000000-0000-4000-8000-000000000001',
   encode(sha256('token-a'::bytea), 'hex'), now() + interval '10 days', 'a1000000-0000-4000-8000-000000000001'),
  ('4b000000-0000-4000-8000-000000000001', 'eb000000-0000-4000-8000-000000000001', 'cb000000-0000-4000-8000-000000000001',
   encode(sha256('token-b'::bytea), 'hex'), now() + interval '10 days', 'b1000000-0000-4000-8000-000000000001');

-- Configuração criada com o escritório, com o apelido tirado do nome
select matches((select apelido from public.config_entrada where escritorio_id = 'ea000000-0000-4000-8000-000000000001'), '^contabil-acao-cia-[0-9a-f]{8}$', 'o apelido sai do nome, sem acento nem símbolo, mais 8 caracteres');
select is((select count(*)::int from public.config_entrada where escritorio_id in ('ea000000-0000-4000-8000-000000000001', 'eb000000-0000-4000-8000-000000000001')), 2, 'cada escritório nasceu com a sua configuração');
select is((select retencao_dias from public.config_entrada where escritorio_id = 'ea000000-0000-4000-8000-000000000001'), 90, 'a retenção padrão é 90 dias');
select is((select pedido_ligado from public.config_entrada where escritorio_id = 'ea000000-0000-4000-8000-000000000001'), false, 'o pedido automático nasce desligado');

insert into public.escritorio (id, cnpj, nome) values ('ec000000-0000-4000-8000-000000000001', '91000006000114', '!!');
select matches((select apelido from public.config_entrada where escritorio_id = 'ec000000-0000-4000-8000-000000000001'), '^escritorio-[0-9a-f]{8}$', 'nome sem letra cai em "escritorio"');

-- Troca de apelido
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
create temporary table apelido_antigo on commit drop as
  select apelido from public.config_entrada where escritorio_id = 'ea000000-0000-4000-8000-000000000001';
grant all on apelido_antigo to authenticated;
select isnt((select public.trocar_apelido_entrada('ea000000-0000-4000-8000-000000000001')), (select apelido from apelido_antigo), 'trocar sem base gera outro apelido');
select is((select count(*)::int from public.config_entrada where apelido = (select apelido from apelido_antigo)), 0, 'o apelido antigo deixa de existir na hora');
select throws_ok($$select public.trocar_apelido_entrada('ea000000-0000-4000-8000-000000000001', 'Com Espaço')$$, '22023', null, 'base fora do formato é recusada');

-- Download do XML: dono lê e fica na trilha; XML apagado não baixa
select is((select public.baixar_xml_da_nota('2a000000-0000-4000-8000-000000000001')), 'ea000000-0000-4000-8000-000000000001/a.xml', 'o dono recebe o caminho do XML');
reset role;
select is((select count(*)::int from public.evento_auditoria where acao = 'nota.xml_baixado' and alvo_id = '2a000000-0000-4000-8000-000000000001' and usuario_id = 'a1000000-0000-4000-8000-000000000001'), 1, 'o download fica na trilha com quem baixou');
select is((select count(*)::int from public.evento_auditoria where acao = 'nota.xml_baixado' and detalhes <> '{}'), 0, 'a trilha não guarda dado da nota');
update public.nota set xml_apagado_em = now() where id = '2a000000-0000-4000-8000-000000000001';
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select throws_ok($$select public.baixar_xml_da_nota('2a000000-0000-4000-8000-000000000001')$$, 'P0001', 'xml_apagado', 'XML apagado pela retenção não baixa');
reset role;

-- Funções do servidor
set local role service_role;

-- cadastro automático do cliente (origem xml)
select is((select criado from public.cadastrar_cliente_do_xml('ea000000-0000-4000-8000-000000000001', '91000007000169', 'Novo Cliente Ltda', null, 'simples', 'SP', '3550308', null)), true, 'cliente novo do XML é criado');
select is((select criado from public.cadastrar_cliente_do_xml('ea000000-0000-4000-8000-000000000001', '91000007000169', 'Outro Nome', null, null, null, null, null)), false, 'o mesmo CNPJ não cria de novo');
select is((select origem::text from public.cliente where escritorio_id = 'ea000000-0000-4000-8000-000000000001' and cnpj = '91000007000169'), 'xml', 'o cliente nasce com origem xml');
select is((select razao_social from public.cliente where escritorio_id = 'ea000000-0000-4000-8000-000000000001' and cnpj = '91000007000169'), 'Novo Cliente Ltda', 'o cliente existente não é sobrescrito');

-- gravar_nota: nova, duplicada, fila de análises
create temporary table gravada on commit drop as
  select * from public.gravar_nota('ea000000-0000-4000-8000-000000000001', 'ca000000-0000-4000-8000-000000000001', '1a000000-0000-4000-8000-000000000001',
    '35261191000003000180550010000000021000000022', 'nfe', '2', '1', '2026-11-06T10:00:00-03:00', '2026-11-01', 'lida', 'valida', 250.50,
    'ea000000-0000-4000-8000-000000000001/b.xml', '{}', 'teste-1', 'req-1');
select is((select criada from gravada), true, 'a nota nova é criada');
reset role;
select is((select count(*)::int from pgmq.q_analises where message ->> 'notaId' = (select nota_id::text from gravada)), 1, 'a nota lida entra na fila analises');
select is((select message ->> 'idRequisicao' from pgmq.q_analises where message ->> 'notaId' = (select nota_id::text from gravada)), 'req-1', 'a mensagem leva o idRequisicao');
select is((select message ->> 'escritorioId' from pgmq.q_analises where message ->> 'notaId' = (select nota_id::text from gravada)), 'ea000000-0000-4000-8000-000000000001', 'e o escritório');
set local role service_role;
select is((select criada from public.gravar_nota('ea000000-0000-4000-8000-000000000001', 'ca000000-0000-4000-8000-000000000001', '1a000000-0000-4000-8000-000000000001',
    '35261191000003000180550010000000021000000022', 'nfe', '2', '1', '2026-11-06T10:00:00-03:00', '2026-11-01', 'lida', 'valida', 250.50, null, '{}', 'teste-1', 'req-2')), false, 'a segunda cópia da chave não cria nota');
reset role;
select is((select count(*)::int from pgmq.q_analises where message ->> 'notaId' = (select nota_id::text from gravada)), 1, 'e não gera análise nova');
select is((select count(*)::int from public.nota where chave = '35261191000003000180550010000000021000000022'), 1, 'sobra uma nota só');

-- nota fora da reforma ou recebida não é analisada
set local role service_role;
create temporary table gravada_fora on commit drop as
  select * from public.gravar_nota('ea000000-0000-4000-8000-000000000001', 'ca000000-0000-4000-8000-000000000001', '1a000000-0000-4000-8000-000000000001',
    '35251191000003000180550010000000031000000033', 'nfe', '3', '1', '2025-11-06T10:00:00-03:00', '2025-11-01', 'fora_da_reforma', 'valida', 10, null, '{}', 'teste-1', 'req-3');
reset role;
select is((select count(*)::int from pgmq.q_analises where message ->> 'notaId' = (select nota_id::text from gravada_fora)), 0, 'nota fora da reforma não vai para análise');

-- cancelamento depois da nota
set local role service_role;
select is((select public.registrar_cancelamento('ea000000-0000-4000-8000-000000000001', '35261191000003000180550010000000021000000022')), true, 'cancelamento acha a nota que já existe');
select is((select situacao::text from public.nota where chave = '35261191000003000180550010000000021000000022'), 'cancelada', 'e a marca como cancelada');

-- cancelamento antes da nota
select is((select public.registrar_cancelamento('ea000000-0000-4000-8000-000000000001', '35261191000003000180550010000000041000000044')), false, 'cancelamento sem nota fica guardado');
create temporary table gravada_cancelada on commit drop as
  select * from public.gravar_nota('ea000000-0000-4000-8000-000000000001', 'ca000000-0000-4000-8000-000000000001', '1a000000-0000-4000-8000-000000000001',
    '35261191000003000180550010000000041000000044', 'nfe', '4', '1', '2026-11-07T10:00:00-03:00', '2026-11-01', 'lida', 'valida', 99, null, '{}', 'teste-1', 'req-4');
select is((select situacao::text from public.nota where id = (select nota_id from gravada_cancelada)), 'cancelada', 'a nota que chega depois do cancelamento nasce cancelada');
reset role;
select is((select count(*)::int from pgmq.q_analises where message ->> 'notaId' = (select nota_id::text from gravada_cancelada)), 0, 'e não vai para análise');
select is((select count(*)::int from privado.cancelamento_pendente where escritorio_id = 'ea000000-0000-4000-8000-000000000001'), 0, 'o cancelamento guardado é consumido');

-- receber_lote: e-mail idempotente pelo Message-ID, por escritório
set local role service_role;
select is((select public.receber_lote('5a000000-0000-4000-8000-000000000001', 'ea000000-0000-4000-8000-000000000001', 'email', null, 'req-5', repeat('a', 64), 'f***@empresa.com.br')), true, 'e-mail novo cria o lote');
select is((select public.receber_lote('5a000000-0000-4000-8000-000000000002', 'ea000000-0000-4000-8000-000000000001', 'email', null, 'req-6', repeat('a', 64), 'f***@empresa.com.br')), false, 'o mesmo Message-ID não cria outro lote');
select is((select public.receber_lote('5b000000-0000-4000-8000-000000000001', 'eb000000-0000-4000-8000-000000000001', 'email', null, 'req-7', repeat('a', 64), null)), true, 'o mesmo Message-ID em outro escritório cria o lote dele');
select is((select public.email_ja_recebido('ea000000-0000-4000-8000-000000000001', repeat('a', 64))), true, 'email_ja_recebido responde sim');
select is((select public.email_ja_recebido('ea000000-0000-4000-8000-000000000001', repeat('b', 64))), false, 'e não para outro Message-ID');
select is((select situacao::text from public.lote where id = '5a000000-0000-4000-8000-000000000001'), 'na_fila', 'o lote do e-mail nasce na fila');
reset role;
select is((select count(*)::int from pgmq.q_lotes where message ->> 'loteId' = '5a000000-0000-4000-8000-000000000001' and message ->> 'idRequisicao' = 'req-5'), 1, 'a mensagem da fila lotes leva loteId e idRequisicao');
select is((select count(*)::int from pgmq.q_lotes where message ->> 'loteId' = '5a000000-0000-4000-8000-000000000002'), 0, 'a repetição não enfileira');
select is((select remetente_mascarado from privado.email_recebido where escritorio_id = 'ea000000-0000-4000-8000-000000000001'), 'f***@empresa.com.br', 'o remetente fica mascarado');
set local role service_role;
select throws_ok($$select public.receber_lote(gen_random_uuid(), 'ea000000-0000-4000-8000-000000000001', 'link', '4b000000-0000-4000-8000-000000000001', 'req-8')$$, '22023', null, 'link de outro escritório é recusado');
select is((select public.receber_lote('5a000000-0000-4000-8000-000000000003', 'ea000000-0000-4000-8000-000000000001', 'link', '4a000000-0000-4000-8000-000000000001', 'req-9')), true, 'lote de link do próprio escritório entra na fila');
select throws_ok($$select public.receber_lote(gen_random_uuid(), 'ea000000-0000-4000-8000-000000000001', 'upload', null, 'req-10')$$, '22023', null, 'upload não passa por aqui');

-- lote_enviado: só sai de aguardando_envio, uma vez
reset role;
insert into public.lote (id, escritorio_id, origem, criado_por) values ('6a000000-0000-4000-8000-000000000001', 'ea000000-0000-4000-8000-000000000001', 'upload', 'a1000000-0000-4000-8000-000000000001');
set local role service_role;
select is((select public.lote_enviado('6a000000-0000-4000-8000-000000000001', 'eb000000-0000-4000-8000-000000000001', 'req-11')), false, 'lote de outro escritório não é enviado');
select is((select public.lote_enviado('6a000000-0000-4000-8000-000000000001', 'ea000000-0000-4000-8000-000000000001', 'req-11')), true, 'o lote enviado entra na fila');
select is((select public.lote_enviado('6a000000-0000-4000-8000-000000000001', 'ea000000-0000-4000-8000-000000000001', 'req-12')), false, 'enviar duas vezes não enfileira duas');
reset role;
select is((select count(*)::int from pgmq.q_lotes where message ->> 'loteId' = '6a000000-0000-4000-8000-000000000001'), 1, 'sobra uma mensagem para o lote');
select is((select situacao::text from public.lote where id = '6a000000-0000-4000-8000-000000000001'), 'na_fila', 'e o lote está na fila');

-- liberar da quarentena
set local request.jwt.claims = '{"sub":"a2000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select is((select public.liberar_quarentena('3a000000-0000-4000-8000-000000000001', '7a000000-0000-4000-8000-000000000001', 'req-13')), '7a000000-0000-4000-8000-000000000001'::uuid, 'o analista libera a assinatura inválida');
select is((select resolucao from public.quarentena where id = '3a000000-0000-4000-8000-000000000001'), 'liberada', 'o item fica liberado');
select is((select resolvido_por from public.quarentena where id = '3a000000-0000-4000-8000-000000000001'), 'a2000000-0000-4000-8000-000000000001'::uuid, 'com quem liberou');
select is((select liberacao_de from public.lote where id = '7a000000-0000-4000-8000-000000000001'), '3a000000-0000-4000-8000-000000000001'::uuid, 'o lote novo aponta para o item liberado');
select is((select situacao::text from public.lote where id = '7a000000-0000-4000-8000-000000000001'), 'na_fila', 'e já está na fila');
select throws_ok($$select public.liberar_quarentena('3a000000-0000-4000-8000-000000000001', gen_random_uuid(), 'req-14')$$, 'P0001', 'ja_resolvida', 'liberar de novo é recusado');
reset role;
insert into public.quarentena (id, escritorio_id, origem, motivo, nome_arquivo, caminho) values
  ('3a000000-0000-4000-8000-000000000002', 'ea000000-0000-4000-8000-000000000001', 'email', 'nao_e_nota', 'a.pdf', 'ea000000-0000-4000-8000-000000000001/q/a.pdf');
set local request.jwt.claims = '{"sub":"a2000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select throws_ok($$select public.liberar_quarentena('3a000000-0000-4000-8000-000000000002', gen_random_uuid(), 'req-15')$$, 'P0001', 'motivo_nao_liberavel', 'não é nota só se descarta');
reset role;

-- retenção: o XML vence pelo prazo do escritório
update public.nota set criado_em = now() - interval '91 days', xml_apagado_em = null where id = '2a000000-0000-4000-8000-000000000001';
update public.config_entrada set retencao_dias = 30 where escritorio_id = 'eb000000-0000-4000-8000-000000000001';
update public.nota set criado_em = now() - interval '40 days' where id = '2b000000-0000-4000-8000-000000000001';
set local role service_role;
select is((select count(*)::int from public.xmls_vencidos(100)), 2, 'vencem o do prazo de 90 dias e o do prazo de 30');
select is((select public.marcar_xmls_apagados(array['2a000000-0000-4000-8000-000000000001']::uuid[])), 1, 'o worker marca o XML como apagado');
select is((select count(*)::int from public.xmls_vencidos(100)), 1, 'ele sai da lista de vencidos');
select isnt((select xml_apagado_em from public.nota where id = '2a000000-0000-4000-8000-000000000001'), null, 'xml_apagado_em fica preenchido');
select is((select count(*)::int from public.nota where id = '2a000000-0000-4000-8000-000000000001'), 1, 'a nota lida continua');

-- quarentena vencida
reset role;
update public.quarentena set recebido_em = now() - interval '100 days' where id = '3a000000-0000-4000-8000-000000000002';
set local role service_role;
select is((select count(*)::int from public.quarentenas_vencidas(100) where quarentena_id = '3a000000-0000-4000-8000-000000000002'), 1, 'a quarentena velha vence');
select is((select public.apagar_quarentenas(array['3a000000-0000-4000-8000-000000000002']::uuid[])), 1, 'e é apagada');

-- resumo da quarentena por motivo: conta até os já resolvidos e só dos escritórios de quem chama
reset role;
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select is((select total from public.quarentena_por_motivo(array['1a000000-0000-4000-8000-000000000001']::uuid[]) where motivo = 'assinatura_invalida'), 1, 'o resumo conta o arquivo da quarentena mesmo liberado');
select is((select count(*)::int from public.quarentena_por_motivo(array['1b000000-0000-4000-8000-000000000001']::uuid[])), 0, 'o resumo não mostra o lote do outro escritório');
reset role;

select * from finish();
rollback;
