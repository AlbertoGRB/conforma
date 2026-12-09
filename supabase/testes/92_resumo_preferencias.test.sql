-- Resumo da manhã (013): preferências da própria pessoa. O número de WhatsApp não entra por aqui:
-- só pela confirmação com código (95). Aqui, e-mail, retirada do número e acesso.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000092', 'authenticated', 'authenticated', 'ana92@teste.local', now(), '{}'),
  ('00000000-0000-0000-0000-000000000000', 'a2000000-0000-4000-8000-000000000092', 'authenticated', 'authenticated', 'fora92@teste.local', now(), '{}');
insert into public.escritorio (id, cnpj, nome) values
  ('ea000000-0000-4000-8000-000000000092', '91900010000139', 'Escritorio A');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000092', 'a1000000-0000-4000-8000-000000000092', 'analista', 'Ana');

select is((select count(*)::int from public.preferencia_resumo where escritorio_id = 'ea000000-0000-4000-8000-000000000092'), 0, 'sem linha vale o padrão: e-mail ligado');
select is((public.canais_do_resumo('ea000000-0000-4000-8000-000000000092', 'a1000000-0000-4000-8000-000000000092')) ->> 'email', 'ana92@teste.local', 'o canal de e-mail vale sem escolha nenhuma');
select is((public.canais_do_resumo('ea000000-0000-4000-8000-000000000092', 'a1000000-0000-4000-8000-000000000092')) -> 'telefone', 'null'::jsonb, 'e o WhatsApp só com o número confirmado');

set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000092","role":"authenticated"}';
set local role authenticated;

select is((select email_ligado from public.salvar_preferencia_do_resumo('ea000000-0000-4000-8000-000000000092', false, false)), false, 'desliga o e-mail');
select is((select email_ligado from public.salvar_preferencia_do_resumo('ea000000-0000-4000-8000-000000000092', true, false)), true, 'e liga de novo');

-- A pessoa não grava número nenhum por aqui: a função nem tem o campo, e a tabela é só leitura para ela
select throws_ok($$insert into public.preferencia_resumo (escritorio_id, usuario_id, whatsapp_telefone, whatsapp_aceite_em) values ('ea000000-0000-4000-8000-000000000092', 'a1000000-0000-4000-8000-000000000092', '+5511900000092', now())$$, '42501', null, 'o número não entra por escrita direta');
select throws_ok($$update public.preferencia_resumo set whatsapp_telefone = '+5511900000092', whatsapp_aceite_em = now()$$, '42501', null, 'nem por atualização direta');
select throws_ok($$select public.guardar_codigo_do_resumo('ea000000-0000-4000-8000-000000000092', 'a1000000-0000-4000-8000-000000000092', '+5511900000092', repeat('a', 64), 10)$$, '42501', null, 'pedir código é só do servidor');
select throws_ok($$select public.confirmar_telefone_do_resumo('ea000000-0000-4000-8000-000000000092', 'a1000000-0000-4000-8000-000000000092', repeat('a', 64))$$, '42501', null, 'confirmar também: nem com o hash certo a pessoa pula o servidor');
select throws_ok($$select * from public.resumo_codigo_whatsapp$$, '42501', null, 'e ninguém lê a tabela dos códigos');

-- Retirar o número apaga o número, o aceite e o pedido de código que esperava
reset role;
select public.guardar_codigo_do_resumo('ea000000-0000-4000-8000-000000000092', 'a1000000-0000-4000-8000-000000000092', '+5511900000092', repeat('b', 64), 10);
select public.confirmar_telefone_do_resumo('ea000000-0000-4000-8000-000000000092', 'a1000000-0000-4000-8000-000000000092', repeat('b', 64));
select is((public.canais_do_resumo('ea000000-0000-4000-8000-000000000092', 'a1000000-0000-4000-8000-000000000092')) ->> 'telefone', '+5511900000092', 'confirmado, o Mensageiro passa a ter o número');
select public.guardar_codigo_do_resumo('ea000000-0000-4000-8000-000000000092', 'a1000000-0000-4000-8000-000000000092', '+5511900000092', repeat('c', 64), 10);

set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000092","role":"authenticated"}';
set local role authenticated;
select is((select whatsapp_telefone from public.salvar_preferencia_do_resumo('ea000000-0000-4000-8000-000000000092', true, true)), null, 'retirar o número o apaga');
select is((select whatsapp_aceite_em from public.preferencia_resumo where escritorio_id = 'ea000000-0000-4000-8000-000000000092'), null, 'e o aceite também');
reset role;
select is((select count(*)::int from public.resumo_codigo_whatsapp where escritorio_id = 'ea000000-0000-4000-8000-000000000092'), 0, 'e o código pendente some junto');

-- Quem não é do escritório não grava nada nele
set local request.jwt.claims = '{"sub":"a2000000-0000-4000-8000-000000000092","role":"authenticated"}';
set local role authenticated;
select throws_ok($$select public.salvar_preferencia_do_resumo('ea000000-0000-4000-8000-000000000092', false, false)$$, '42501', null, 'quem não é membro não salva preferência');
reset role;
select is((select count(*)::int from public.preferencia_resumo where usuario_id = 'a2000000-0000-4000-8000-000000000092'), 0, 'e nada foi gravado');

select * from finish();
rollback;
