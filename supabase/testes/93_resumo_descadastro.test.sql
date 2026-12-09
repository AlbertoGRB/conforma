-- Resumo da manhã (013): o token de descadastro vale uma vez, só existe como hash e desliga só o e-mail.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000093', 'authenticated', 'authenticated', 'ana93@teste.local', now(), '{}');
insert into public.escritorio (id, cnpj, nome) values ('ea000000-0000-4000-8000-000000000093', '91900001000148', 'Escritorio A');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000093', 'a1000000-0000-4000-8000-000000000093', 'analista', 'Ana');
insert into public.preferencia_resumo (escritorio_id, usuario_id, email_ligado, whatsapp_telefone, whatsapp_aceite_em) values
  ('ea000000-0000-4000-8000-000000000093', 'a1000000-0000-4000-8000-000000000093', true, '+5511900000093', now());

select is(public.criar_descadastro_do_resumo('ea000000-0000-4000-8000-000000000093', 'a1000000-0000-4000-8000-000000000093', repeat('b', 64), 180), true, 'cria o token');
select throws_ok($$select public.criar_descadastro_do_resumo('ea000000-0000-4000-8000-000000000093', 'a1000000-0000-4000-8000-000000000093', 'token-em-claro', 180)$$, '23514', null, 'só o hash entra: texto que não é SHA-256 é recusado');
select is(public.criar_descadastro_do_resumo('ea000000-0000-4000-8000-000000000093', gen_random_uuid(), repeat('c', 64), 180), false, 'não cria token para quem não é do escritório');

select is(public.descadastrar_do_resumo(repeat('d', 64)), false, 'token que não existe não faz nada');
select is((select email_ligado from public.preferencia_resumo where escritorio_id = 'ea000000-0000-4000-8000-000000000093'), true, 'e o e-mail segue ligado');

select is(public.descadastrar_do_resumo(repeat('b', 64)), true, 'o token certo descadastra');
select is((select email_ligado from public.preferencia_resumo where escritorio_id = 'ea000000-0000-4000-8000-000000000093'), false, 'o e-mail fica desligado');
select is((select whatsapp_telefone from public.preferencia_resumo where escritorio_id = 'ea000000-0000-4000-8000-000000000093'), '+5511900000093', 'sem mexer no WhatsApp');
select isnt((select usado_em from public.resumo_descadastro where token_hash = repeat('b', 64)), null, 'o token fica marcado como usado');

update public.preferencia_resumo set email_ligado = true;
select is(public.descadastrar_do_resumo(repeat('b', 64)), false, 'o mesmo token não vale duas vezes');
select is((select email_ligado from public.preferencia_resumo where escritorio_id = 'ea000000-0000-4000-8000-000000000093'), true, 'e não desliga de novo');

-- Token vencido
insert into public.resumo_descadastro (token_hash, escritorio_id, usuario_id, expira_em) values
  (repeat('e', 64), 'ea000000-0000-4000-8000-000000000093', 'a1000000-0000-4000-8000-000000000093', now() - interval '1 minute');
select is(public.descadastrar_do_resumo(repeat('e', 64)), false, 'token vencido não vale');

-- Sem preferência gravada, o descadastro cria a linha com o e-mail desligado
delete from public.preferencia_resumo;
insert into public.resumo_descadastro (token_hash, escritorio_id, usuario_id, expira_em) values
  (repeat('f', 64), 'ea000000-0000-4000-8000-000000000093', 'a1000000-0000-4000-8000-000000000093', now() + interval '1 day');
select is(public.descadastrar_do_resumo(repeat('f', 64)), true, 'descadastra quem nunca mexeu nas preferências');
select is((select email_ligado from public.preferencia_resumo where escritorio_id = 'ea000000-0000-4000-8000-000000000093'), false, 'e o e-mail fica desligado');
select is((public.canais_do_resumo('ea000000-0000-4000-8000-000000000093', 'a1000000-0000-4000-8000-000000000093')) -> 'email', 'null'::jsonb, 'o Mensageiro deixa de ter o e-mail');

select * from finish();
rollback;
