-- Correções da revisão de segurança da onda 3: retrato do relatório, texto e conta do aviso, PDF órfão.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000082', 'authenticated', 'authenticated', 'dono-a82@teste.local', now(), '{}'),
  ('00000000-0000-0000-0000-000000000000', 'a2000000-0000-4000-8000-000000000082', 'authenticated', 'authenticated', 'analista-a82@teste.local', now(), '{}'),
  ('00000000-0000-0000-0000-000000000000', 'b1000000-0000-4000-8000-000000000082', 'authenticated', 'authenticated', 'dono-b82@teste.local', now(), '{}');
insert into public.escritorio (id, cnpj, nome, nome_fantasia, logo_caminho) values
  ('ea000000-0000-4000-8000-000000000082', '91000001000191', 'Escritorio A', 'Aurora Contabil', 'ea000000-0000-4000-8000-000000000082/logo.png'),
  ('eb000000-0000-4000-8000-000000000082', '91000002000136', 'Escritorio B', null, 'eb000000-0000-4000-8000-000000000082/logo.png');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000082', 'a1000000-0000-4000-8000-000000000082', 'dono', 'Dono A'),
  ('ea000000-0000-4000-8000-000000000082', 'a2000000-0000-4000-8000-000000000082', 'analista', 'Analista A'),
  ('eb000000-0000-4000-8000-000000000082', 'b1000000-0000-4000-8000-000000000082', 'dono', 'Dono B');
insert into public.cliente (id, escritorio_id, cnpj, razao_social, origem) values
  ('ca000000-0000-4000-8000-000000000082', 'ea000000-0000-4000-8000-000000000082', '91000003000180', 'Cliente A', 'manual'),
  ('cb000000-0000-4000-8000-000000000082', 'eb000000-0000-4000-8000-000000000082', '91000004000125', 'Cliente B', 'manual');

/* ---------- 1. Relatório: o banco decide logo, nome e CNPJ ---------- */

set local request.jwt.claims = '{"sub":"a2000000-0000-4000-8000-000000000082","role":"authenticated"}';
set local role authenticated;
create temp table rel (id uuid);
grant all on rel to authenticated;
insert into rel select id from public.criar_rascunho_do_relatorio('ca000000-0000-4000-8000-000000000082', '2026-11-01', 'dono', array['resumo'],
  '{"versaoDoModelo":1,"escritorio":{"nome":"Outro Escritorio","corHex":"#1D3A6E","logoCaminho":"eb000000-0000-4000-8000-000000000082/logo.png"},"cliente":{"nome":"Cliente Falso","cnpj":"11222333000181","nomeOcultado":false}}',
  null, 'reserva', '1.0.0');
reset role;
select is((select dados #>> '{escritorio,logoCaminho}' from public.relatorio where id = (select id from rel)),
  'ea000000-0000-4000-8000-000000000082/logo.png', 'o logo vem da tabela do escritório, não do chamador');
select is((select dados #>> '{escritorio,nome}' from public.relatorio where id = (select id from rel)), 'Aurora Contabil', 'o nome do escritório vem da tabela');
select is((select dados #>> '{cliente,cnpj}' from public.relatorio where id = (select id from rel)), '91000003000180', 'o CNPJ do cliente vem da tabela');
select is((select dados #>> '{cliente,nome}' from public.relatorio where id = (select id from rel)), 'Cliente A', 'o nome do cliente vem da tabela');
select is((select dados #>> '{escritorio,corHex}' from public.relatorio where id = (select id from rel)), '#1D3A6E', 'o resto do retrato fica como veio');

set local role authenticated;
create temp table rel2 (id uuid);
grant all on rel2 to authenticated;
insert into rel2 select id from public.criar_rascunho_do_relatorio('ca000000-0000-4000-8000-000000000082', '2026-11-01', 'fiscal', array['resumo'],
  '{"versaoDoModelo":1,"escritorio":{"nome":"X","corHex":"#1D3A6E","logoCaminho":null},"cliente":{"nome":null,"cnpj":"11222333000181","nomeOcultado":true}}',
  null, 'reserva', '1.0.0');
reset role;
select is((select dados #>> '{escritorio,logoCaminho}' from public.relatorio where id = (select id from rel2)), null, 'logo omitido pelo chamador continua omitido');
select is((select dados #>> '{cliente,nome}' from public.relatorio where id = (select id from rel2)), null, 'nome ocultado continua oculto');

/* ---------- 2. Aviso: conta e texto conferidos no banco ---------- */

insert into public.contato_cliente (id, escritorio_id, cliente_id, nome, telefone, email, recebe_avisos) values
  ('c1000000-0000-4000-8000-000000000082', 'ea000000-0000-4000-8000-000000000082', 'ca000000-0000-4000-8000-000000000082', 'Contato Ficticio', '+5511900000000', 'contato@cliente.test', true);
insert into public.nota (id, escritorio_id, cliente_id, chave, modelo, numero, emitida_em, competencia,
  situacao, assinatura, valor_total, caminho_xml, lida, versao_leitor) values
  ('2a000000-0000-4000-8000-000000000082', 'ea000000-0000-4000-8000-000000000082', 'ca000000-0000-4000-8000-000000000082',
   '35261191000003000180550010000000701000000011', 'nfe', '18204', '2026-11-05T10:00:00-03:00', '2026-11-01', 'lida', 'valida', 100.00, 'a.xml',
   '{"ambiente":"producao","emitente":{"cnpj":"91000003000180","razaoSocial":"Emitente Ficticio","uf":"MG","municipioIbge":"3127107","simples":false},
     "destinatario":{"tipo":"cpf","cnpj":null,"uf":"SP","municipioIbge":"3550308"},
     "itens":[{"n":1,"ncm":"73181500","nbs":null,"cfop":"5102","descricao":"Parafuso ficticio","quantidade":"10","unidade":"CX","cst":"000","cClassTrib":"000001","componentes":{"vProd":"100"}}]}', 'teste-1');
insert into public.analise (id, escritorio_id, cliente_id, nota_id, resultado, versao_regras, versao_motor, versao_motor_chave,
  versao_leitor, entrada_hash, conferencias, itens) values
  ('aa000000-0000-4000-8000-000000000082', 'ea000000-0000-4000-8000-000000000082', 'ca000000-0000-4000-8000-000000000082', '2a000000-0000-4000-8000-000000000082',
   'com_pendencia', '1.0.0', '{}', 'k', '2.0.0', repeat('a', 64), '{}', '[]');
insert into public.causa (id, escritorio_id, cliente_id, codigo, chave, severidade, pendencias_abertas, pendencias_total, notas_abertas) values
  ('ce000000-0000-4000-8000-000000000082', 'ea000000-0000-4000-8000-000000000082', 'ca000000-0000-4000-8000-000000000082', 'classificacao_incompativel', 'k1', 'bloqueia', 1, 1, 1);
insert into public.pendencia (id, escritorio_id, cliente_id, nota_id, causa_id, analise_id, primeira_analise_id, codigo, severidade, item, campo, impacto_centavos, dados, detectada_em) values
  ('b1000000-0000-4000-8000-000000000082', 'ea000000-0000-4000-8000-000000000082', 'ca000000-0000-4000-8000-000000000082', '2a000000-0000-4000-8000-000000000082',
   'ce000000-0000-4000-8000-000000000082', 'aa000000-0000-4000-8000-000000000082', 'aa000000-0000-4000-8000-000000000082', 'classificacao_incompativel', 'bloqueia', 1, 'cst', 162527, '{"ncm":"73181500"}', now() - interval '1 hour');
insert into public.whatsapp_escritorio (escritorio_id, instancia, situacao, resposta_automatica, canal_atendimento) values
  ('ea000000-0000-4000-8000-000000000082', 'inst-82', 'conectado', 'resposta', 'atendimento@aurora.test');

create function pg_temp.tenta_aviso(p_texto text, p_req text) returns uuid language sql as
$f$ select public.criar_aviso('ca000000-0000-4000-8000-000000000082', 'c1000000-0000-4000-8000-000000000082', 'whatsapp', 'Assunto', p_texto, 'ia', false, 'm', null,
  '[{"causaId":"ce000000-0000-4000-8000-000000000082"}]', p_req) $f$;
grant execute on function pg_temp.tenta_aviso(text, text) to authenticated;

set local request.jwt.claims = '{"sub":"a2000000-0000-4000-8000-000000000082","role":"authenticated"}';
set local role authenticated;
select throws_ok($$select pg_temp.tenta_aviso('CPF 529.982.247-25 do sócio', 'r1')$$, 'P0001', 'texto_invalido', 'recusa CPF com máscara');
select throws_ok($$select pg_temp.tenta_aviso('CPF 52998224725 do sócio', 'r2')$$, 'P0001', 'texto_invalido', 'recusa CPF sem máscara');
select throws_ok($$select pg_temp.tenta_aviso('CNPJ 11.222.333/0001-81', 'r3')$$, 'P0001', 'texto_invalido', 'recusa CNPJ com máscara');
select throws_ok($$select pg_temp.tenta_aviso('CNPJ 11222333000181', 'r4')$$, 'P0001', 'texto_invalido', 'recusa CNPJ sem máscara');
select throws_ok($$select pg_temp.tenta_aviso('CNPJ 12ABC34501DE35', 'r5')$$, 'P0001', 'texto_invalido', 'recusa CNPJ alfanumérico');
select throws_ok($$select pg_temp.tenta_aviso('chave 35270211222333000181550010000182041000182047', 'r6')$$, 'P0001', 'texto_invalido', 'recusa chave de acesso');
select throws_ok($$select pg_temp.tenta_aviso('chave 3527 0211 2223 3300 0181 5500 1000 0182 0410 0018 2047', 'r7')$$, 'P0001', 'texto_invalido', 'recusa chave em grupos');
select throws_ok($$select pg_temp.tenta_aviso('protocolo 12345678901234567890', 'r8')$$, 'P0001', 'texto_invalido', 'recusa sequência longa');
select throws_ok($$select pg_temp.tenta_aviso('   ', 'r9')$$, 'P0001', 'texto_invalido', 'recusa texto vazio');
reset role;
select is((select count(*)::int from public.aviso where escritorio_id = 'ea000000-0000-4000-8000-000000000082'), 0, 'nada foi gravado nas recusas');
select is((select count(*)::int from pgmq.q_avisos where message ->> 'escritorioId' = 'ea000000-0000-4000-8000-000000000082'), 0, 'nem enfileirado');

set local role authenticated;
select lives_ok($$select pg_temp.tenta_aviso('NF-e 18.204 e NF-e 18.211: diferença de R$ 1.234,56 em 10/02/2027. Fale conosco: (11) 98765-4321 ou +55 11 98765-4321', 'r-ok')$$, 'número de nota, valor em reais, data e telefone passam');
reset role;
select is((select count(*)::int from public.aviso where escritorio_id = 'ea000000-0000-4000-8000-000000000082'), 1, 'e o aviso é gravado');

update public.assinatura set situacao = 'suspensa' where escritorio_id = 'ea000000-0000-4000-8000-000000000082';
set local role authenticated;
select throws_ok($$select pg_temp.tenta_aviso('Texto limpo', 'r-susp')$$, 'P0001', 'conta_suspensa', 'conta suspensa não cria aviso');
reset role;
select is((select count(*)::int from public.aviso where escritorio_id = 'ea000000-0000-4000-8000-000000000082'), 1, 'e nada novo é gravado');
update public.assinatura set situacao = 'cancelada' where escritorio_id = 'ea000000-0000-4000-8000-000000000082';
set local role authenticated;
select throws_ok($$select pg_temp.tenta_aviso('Texto limpo', 'r-canc')$$, 'P0001', 'conta_suspensa', 'conta cancelada também não');
reset role;

/* ---------- 3. PDF órfão no Storage ---------- */

insert into public.relatorio (id, escritorio_id, cliente_id, competencia, linguagem, secoes, situacao, dados, versao_regras, versao_modelo, criado_por, gerado_em, arquivo_caminho) values
  ('31000000-0000-4000-8000-000000000082', 'ea000000-0000-4000-8000-000000000082', 'ca000000-0000-4000-8000-000000000082', '2026-05-01', 'dono', array['resumo'], 'pronto', '{}', '1', 1, 'a1000000-0000-4000-8000-000000000082', now(), 'ea000000-0000-4000-8000-000000000082/ca000000-0000-4000-8000-000000000082/com-linha.pdf'),
  ('32000000-0000-4000-8000-000000000082', 'eb000000-0000-4000-8000-000000000082', 'cb000000-0000-4000-8000-000000000082', '2026-05-01', 'dono', array['resumo'], 'pronto', '{}', '1', 1, 'b1000000-0000-4000-8000-000000000082', now(), 'eb000000-0000-4000-8000-000000000082/cb000000-0000-4000-8000-000000000082/do-cliente-apagado.pdf');
insert into storage.objects (bucket_id, name, created_at) values
  ('relatorios', 'ea000000-0000-4000-8000-000000000082/ca000000-0000-4000-8000-000000000082/com-linha.pdf', now() - interval '3 days'),
  ('relatorios', 'eb000000-0000-4000-8000-000000000082/cb000000-0000-4000-8000-000000000082/do-cliente-apagado.pdf', now() - interval '3 days'),
  ('relatorios', 'ea000000-0000-4000-8000-000000000082/ca000000-0000-4000-8000-000000000082/caminho-perdido.pdf', now() - interval '2 days'),
  ('relatorios', 'ea000000-0000-4000-8000-000000000082/ca000000-0000-4000-8000-000000000082/recem-gravado.pdf', now() - interval '2 hours'),
  ('marcas', 'ea000000-0000-4000-8000-000000000082/outro-bucket.png', now() - interval '5 days');

set local role service_role;
select is((select count(*)::int from public.relatorios_orfaos(100)), 1, 'só o objeto sem linha e com mais de 1 dia é órfão');
select is((select caminho from public.relatorios_orfaos(100)), 'ea000000-0000-4000-8000-000000000082/ca000000-0000-4000-8000-000000000082/caminho-perdido.pdf', 'e é o que perdeu o caminho');
reset role;

-- Apagar o cliente leva a linha por cascata; o PDF fica no bucket e passa a ser órfão.
delete from public.cliente where id = 'cb000000-0000-4000-8000-000000000082';
set local role service_role;
select is((select count(*)::int from public.relatorios_orfaos(100)), 2, 'o PDF do cliente apagado vira órfão');
select is((select count(*)::int from public.relatorios_orfaos(1)), 1, 'o teto por chamada vale');
select is((select count(*)::int from public.relatorios_orfaos(100) where caminho like '%recem-gravado%' or caminho like '%com-linha%' or caminho like '%outro-bucket%'), 0, 'gravado há pouco, com linha e de outro bucket ficam de fora');
reset role;

select is(has_function_privilege('authenticated', 'public.relatorios_orfaos(integer)', 'execute'), false, 'authenticated não lista órfãos');
select is(has_function_privilege('anon', 'public.relatorios_orfaos(integer)', 'execute'), false, 'anon não lista órfãos');
select is(has_function_privilege('service_role', 'public.relatorios_orfaos(integer)', 'execute'), true, 'service_role lista');

select * from finish();
rollback;
