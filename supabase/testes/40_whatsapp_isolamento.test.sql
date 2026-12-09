-- WhatsApp de avisos (016): isolamento por escritório, papéis, colunas escondidas e teto de 150.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000016', 'authenticated', 'authenticated', 'dono-a@teste.local', now(), '{}'),
  ('00000000-0000-0000-0000-000000000000', 'a2000000-0000-4000-8000-000000000016', 'authenticated', 'authenticated', 'analista-a@teste.local', now(), '{}'),
  ('00000000-0000-0000-0000-000000000000', 'a3000000-0000-4000-8000-000000000016', 'authenticated', 'authenticated', 'leitura-a@teste.local', now(), '{}'),
  ('00000000-0000-0000-0000-000000000000', 'b1000000-0000-4000-8000-000000000016', 'authenticated', 'authenticated', 'dono-b@teste.local', now(), '{}');
insert into public.escritorio (id, cnpj, nome) values
  ('ea000000-0000-4000-8000-000000000016', '91000001000191', 'Escritorio A'),
  ('eb000000-0000-4000-8000-000000000016', '91000002000136', 'Escritorio B');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000016', 'a1000000-0000-4000-8000-000000000016', 'dono', 'Dono A'),
  ('ea000000-0000-4000-8000-000000000016', 'a2000000-0000-4000-8000-000000000016', 'analista', 'Analista A'),
  ('ea000000-0000-4000-8000-000000000016', 'a3000000-0000-4000-8000-000000000016', 'leitura', 'Leitura A'),
  ('eb000000-0000-4000-8000-000000000016', 'b1000000-0000-4000-8000-000000000016', 'dono', 'Dono B');

insert into public.whatsapp_escritorio (escritorio_id, instancia, situacao, numero_mascarado) values
  ('ea000000-0000-4000-8000-000000000016', 'conforma-aaaa', 'conectado', '+55 11 9••••-1234'),
  ('eb000000-0000-4000-8000-000000000016', 'conforma-bbbb', 'caiu', '+55 21 9••••-5678');
insert into public.mensagem (id, escritorio_id, tipo, canal, destino_mascarado, destino_hash, chave_deduplicacao, texto, situacao) values
  ('a0000000-0000-4000-8000-000000000016', 'ea000000-0000-4000-8000-000000000016', 'aviso_cliente', 'whatsapp', '+55 11 9••••-1234', repeat('a', 64), 'k1', 'texto da A', 'enviada'),
  ('b0000000-0000-4000-8000-000000000016', 'eb000000-0000-4000-8000-000000000016', 'aviso_cliente', 'email', 'b•••@exemplo.com', repeat('b', 64), 'k2', 'texto da B', 'enviada');

select is(
  (select resposta_automatica from public.whatsapp_escritorio where instancia = 'conforma-aaaa') like 'Este número envia só avisos%',
  true, 'a resposta automática nasce com um texto padrão');

/* ---------- dono do A ---------- */
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000016","role":"authenticated"}';
set local role authenticated;

select is((select count(*)::int from public.whatsapp_escritorio), 1, 'o dono do A vê só a linha do A');
select is((select situacao::text from public.whatsapp_escritorio), 'conectado', 'e a situação dela');
select throws_ok($$select segredo_id from public.whatsapp_escritorio$$, '42501', null, 'o id do segredo não é legível');
select throws_ok($$select instancia from public.whatsapp_escritorio$$, '42501', null, 'o nome da instância não é legível');
select throws_ok($$select alertado_em from public.whatsapp_escritorio$$, '42501', null, 'a hora do alerta não é legível');

select lives_ok(
  $$update public.whatsapp_escritorio set teto_diario = 100, canal_atendimento = '(11) 3000-0000' where escritorio_id = 'ea000000-0000-4000-8000-000000000016'$$,
  'o dono ajusta o teto e o canal de atendimento');
select is((select teto_diario from public.whatsapp_escritorio), 100, 'o teto mudou');
select throws_ok(
  $$update public.whatsapp_escritorio set teto_diario = 151 where escritorio_id = 'ea000000-0000-4000-8000-000000000016'$$,
  '23514', null, 'teto acima de 150 é recusado');
select throws_ok(
  $$update public.whatsapp_escritorio set teto_diario = 0 where escritorio_id = 'ea000000-0000-4000-8000-000000000016'$$,
  '23514', null, 'teto zero é recusado');
select throws_ok(
  $$update public.whatsapp_escritorio set janela_inicio = '21:00', janela_fim = '08:00' where escritorio_id = 'ea000000-0000-4000-8000-000000000016'$$,
  '23514', null, 'janela invertida é recusada');
select throws_ok($$update public.whatsapp_escritorio set situacao = 'conectado'$$, '42501', null, 'o dono não muda a situação');
select throws_ok($$update public.whatsapp_escritorio set segredo_id = gen_random_uuid()$$, '42501', null, 'nem o id do segredo');
select throws_ok($$delete from public.whatsapp_escritorio$$, '42501', null, 'nem apaga a linha');
select throws_ok(
  $$insert into public.whatsapp_escritorio (escritorio_id, instancia) values ('ea000000-0000-4000-8000-000000000016', 'x')$$,
  '42501', null, 'nem cria a linha: isso é do servidor');

update public.whatsapp_escritorio set teto_diario = 10 where escritorio_id = 'eb000000-0000-4000-8000-000000000016';
select is((select count(*)::int from public.whatsapp_escritorio where teto_diario = 10), 0, 'o dono do A não altera a linha do B');

select is((select count(*)::int from public.mensagem), 1, 'o histórico do A tem só a mensagem do A');
select throws_ok($$select texto from public.mensagem$$, '42501', null, 'o texto da mensagem não sai pelo histórico');
select throws_ok($$select destino_hash from public.mensagem$$, '42501', null, 'nem o hash do destino');
select throws_ok(
  $$insert into public.mensagem (escritorio_id, tipo, destino_mascarado, destino_hash, chave_deduplicacao)
    values ('ea000000-0000-4000-8000-000000000016', 'teste', 'x', repeat('c', 64), 'k')$$,
  '42501', null, 'o navegador não grava mensagem');
select throws_ok($$update public.mensagem set situacao = 'lida'$$, '42501', null, 'nem muda a situação');

/* ---------- analista e leitura do A ---------- */
reset role;
set local request.jwt.claims = '{"sub":"a2000000-0000-4000-8000-000000000016","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.whatsapp_escritorio), 1, 'o analista vê a situação do WhatsApp');
select is((select count(*)::int from public.mensagem), 1, 'o analista vê o histórico');
update public.whatsapp_escritorio set teto_diario = 5;
select is((select teto_diario from public.whatsapp_escritorio), 100, 'o analista não altera a configuração');

reset role;
set local request.jwt.claims = '{"sub":"a3000000-0000-4000-8000-000000000016","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.whatsapp_escritorio), 1, 'a leitura vê a situação (a faixa de queda)');
select is((select count(*)::int from public.mensagem), 0, 'a leitura não vê o histórico');

/* ---------- dono do B ---------- */
reset role;
set local request.jwt.claims = '{"sub":"b1000000-0000-4000-8000-000000000016","role":"authenticated"}';
set local role authenticated;
select is((select situacao::text from public.whatsapp_escritorio), 'caiu', 'o B vê só a própria situação');
select is((select count(*)::int from public.mensagem where escritorio_id = 'ea000000-0000-4000-8000-000000000016'), 0, 'e nenhuma mensagem do A');

/* ---------- anon ---------- */
reset role;
set local role anon;
select throws_ok($$select 1 from public.whatsapp_escritorio$$, '42501', null, 'anon não lê o WhatsApp');
select throws_ok($$select 1 from public.mensagem$$, '42501', null, 'anon não lê o histórico');

select * from finish();
rollback;
