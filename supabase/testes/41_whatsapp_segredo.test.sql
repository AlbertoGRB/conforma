-- WhatsApp de avisos (016): o segredo da instância mora no Vault e só o service_role chega nele.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000116', 'authenticated', 'authenticated', 'dono-a@teste.local', now(), '{}');
insert into public.escritorio (id, cnpj, nome) values
  ('ea000000-0000-4000-8000-000000000116', '91000001000191', 'Escritorio A'),
  ('eb000000-0000-4000-8000-000000000116', '91000002000136', 'Escritorio B');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000116', 'a1000000-0000-4000-8000-000000000116', 'dono', 'Dono A');
insert into public.whatsapp_escritorio (escritorio_id, instancia) values
  ('ea000000-0000-4000-8000-000000000116', 'conforma-aaaa'),
  ('eb000000-0000-4000-8000-000000000116', 'conforma-bbbb');

select is(has_function_privilege('authenticated', 'public.whatsapp_guardar_segredo(uuid, text)', 'execute'), false, 'authenticated não guarda segredo');
select is(has_function_privilege('authenticated', 'public.whatsapp_ler_segredo(text)', 'execute'), false, 'authenticated não lê segredo');
select is(has_function_privilege('authenticated', 'public.whatsapp_apagar_segredo(uuid)', 'execute'), false, 'authenticated não apaga segredo');
select is(has_function_privilege('anon', 'public.whatsapp_ler_segredo(text)', 'execute'), false, 'anon não lê segredo');
select is(has_function_privilege('service_role', 'public.whatsapp_ler_segredo(text)', 'execute'), true, 'o service_role lê');

set local role service_role;

select isnt(public.whatsapp_guardar_segredo('ea000000-0000-4000-8000-000000000116', '{"token":"tok-a","webhook":"seg-a"}'), null, 'guarda o segredo e devolve o id');
select is(
  (select segredo from public.whatsapp_ler_segredo('conforma-aaaa')),
  '{"token":"tok-a","webhook":"seg-a"}', 'lê de volta pelo nome da instância');
select is(
  (select escritorio_id from public.whatsapp_ler_segredo('conforma-aaaa')),
  'ea000000-0000-4000-8000-000000000116'::uuid, 'junto com o escritório dono da instância');
select is((select count(*)::int from public.whatsapp_ler_segredo('conforma-bbbb')), 0, 'instância sem segredo não devolve linha');
select is((select count(*)::int from public.whatsapp_ler_segredo('nao-existe')), 0, 'instância inexistente também não');

create temporary table id_antes on commit drop as
  select segredo_id from public.whatsapp_escritorio where escritorio_id = 'ea000000-0000-4000-8000-000000000116';
select public.whatsapp_guardar_segredo('ea000000-0000-4000-8000-000000000116', '{"token":"tok-novo","webhook":"seg-novo"}');
select is(
  (select segredo_id from public.whatsapp_escritorio where escritorio_id = 'ea000000-0000-4000-8000-000000000116'),
  (select segredo_id from id_antes), 'guardar de novo troca o conteúdo e mantém o id');
select is((select segredo from public.whatsapp_ler_segredo('conforma-aaaa')), '{"token":"tok-novo","webhook":"seg-novo"}', 'o conteúdo novo vale');

select throws_ok(
  $$select public.whatsapp_guardar_segredo('11111111-1111-4111-8111-111111111111', 'x')$$,
  'P0002', null, 'sem linha do escritório não guarda');

reset role;

select is(
  (select count(*)::int from public.whatsapp_escritorio w where to_jsonb(w)::text like '%tok-novo%' or to_jsonb(w)::text like '%seg-novo%'),
  0, 'o texto do segredo não aparece na linha do escritório');
select is(
  (select count(*)::int from vault.secrets where secret like '%tok-novo%'),
  0, 'e o Vault guarda cifrado');

set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000116","role":"authenticated"}';
set local role authenticated;
select throws_ok($$select * from vault.decrypted_secrets$$, '42501', null, 'o navegador não lê o Vault');
select throws_ok($$select * from public.whatsapp_ler_segredo('conforma-aaaa')$$, '42501', null, 'nem pela função');

reset role;
set local role service_role;
select public.whatsapp_apagar_segredo('ea000000-0000-4000-8000-000000000116');
select is(
  (select segredo_id from public.whatsapp_escritorio where escritorio_id = 'ea000000-0000-4000-8000-000000000116'),
  null::uuid, 'apagar solta o id do segredo');
select is((select count(*)::int from public.whatsapp_ler_segredo('conforma-aaaa')), 0, 'e a instância deixa de ter segredo');
reset role;
select is((select count(*)::int from vault.secrets where name = 'whatsapp:ea000000-0000-4000-8000-000000000116'), 0, 'o segredo sai do Vault');
select lives_ok($$select public.whatsapp_apagar_segredo('ea000000-0000-4000-8000-000000000116')$$, 'apagar duas vezes não quebra');

select * from finish();
rollback;
