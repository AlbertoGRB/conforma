-- Convite com cadastro: o servidor lê o convite pelo token e, para quem ainda não tem conta, cria a
-- conta e aceita o convite numa ida só. As duas funções novas são só do service_role.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000083', 'authenticated', 'authenticated', 'dono-83@teste.local', now(), '{"nome":"Dono"}'),
  ('00000000-0000-0000-0000-000000000000', 'c1000000-0000-4000-8000-000000000083', 'authenticated', 'authenticated', 'Ja.Tem.Conta@Teste.Local', now(), '{"nome":"Já Tem Conta"}');

insert into public.escritorio (id, cnpj, nome) values
  ('ea000000-0000-4000-8000-000000000083', '91000083000174', 'Escritorio Cadastro');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000083', 'a1000000-0000-4000-8000-000000000083', 'dono', 'Dono');

insert into public.convite (id, escritorio_id, email, papel, token_hash, expira_em, aceito_em, cancelado_em) values
  ('1c000000-0000-4000-8000-000000000001', 'ea000000-0000-4000-8000-000000000083', 'nova@teste.local', 'analista',
    encode(sha256(convert_to('token-aberto-0001', 'UTF8')), 'hex'), now() + interval '7 days', null, null),
  ('1c000000-0000-4000-8000-000000000002', 'ea000000-0000-4000-8000-000000000083', 'ja.tem.conta@teste.local', 'leitura',
    encode(sha256(convert_to('token-com-conta-0002', 'UTF8')), 'hex'), now() + interval '7 days', null, null),
  ('1c000000-0000-4000-8000-000000000003', 'ea000000-0000-4000-8000-000000000083', 'nova@teste.local', 'analista',
    encode(sha256(convert_to('token-vencido-0003', 'UTF8')), 'hex'), now() - interval '1 minute', null, null),
  ('1c000000-0000-4000-8000-000000000004', 'ea000000-0000-4000-8000-000000000083', 'nova@teste.local', 'analista',
    encode(sha256(convert_to('token-usado-0004', 'UTF8')), 'hex'), now() + interval '7 days', now(), null),
  ('1c000000-0000-4000-8000-000000000005', 'ea000000-0000-4000-8000-000000000083', 'nova@teste.local', 'analista',
    encode(sha256(convert_to('token-cancelado-0005', 'UTF8')), 'hex'), now() + interval '7 days', null, now());

-- ---------- quem pode chamar ----------
select is(has_function_privilege('anon', 'public.convite_para_cadastro(text)', 'execute'), false, 'anon não lê convite');
select is(has_function_privilege('authenticated', 'public.convite_para_cadastro(text)', 'execute'), false, 'authenticated não lê convite');
select is(has_function_privilege('service_role', 'public.convite_para_cadastro(text)', 'execute'), true, 'o servidor lê o convite');
select is(has_function_privilege('anon', 'public.aceitar_convite_da_conta_nova(text, uuid)', 'execute'), false, 'anon não aceita por outra pessoa');
select is(has_function_privilege('authenticated', 'public.aceitar_convite_da_conta_nova(text, uuid)', 'execute'), false, 'authenticated não aceita por outra pessoa');
select is(has_function_privilege('service_role', 'public.aceitar_convite_da_conta_nova(text, uuid)', 'execute'), true, 'o servidor aceita pela conta nova');

-- ---------- leitura do convite pelo token ----------
select results_eq(
  $$select escritorio_nome, email::text, papel::text, tem_conta from public.convite_para_cadastro('token-aberto-0001')$$,
  $$values ('Escritorio Cadastro'::text, 'nova@teste.local'::text, 'analista'::text, false)$$,
  'devolve o escritório, o e-mail, o papel e que a conta ainda não existe'
);
select is((select tem_conta from public.convite_para_cadastro('token-com-conta-0002')), true, 'sabe que o e-mail já tem conta, sem olhar maiúscula');
select is((select count(*)::int from public.convite_para_cadastro('token-vencido-0003')), 0, 'convite vencido não aparece');
select is((select count(*)::int from public.convite_para_cadastro('token-usado-0004')), 0, 'convite usado não aparece');
select is((select count(*)::int from public.convite_para_cadastro('token-cancelado-0005')), 0, 'convite cancelado não aparece');
select is((select count(*)::int from public.convite_para_cadastro('token-que-nao-existe')), 0, 'token errado não aparece');
select is((select count(*)::int from public.convite_para_cadastro(null)), 0, 'token nulo não aparece');

-- ---------- aceite pela conta recém-criada ----------
insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'c4000000-0000-4000-8000-000000000083', 'authenticated', 'authenticated', 'nova@teste.local', now(), '{"nome":"Pessoa Nova"}');

select throws_ok($$select public.aceitar_convite_da_conta_nova('token-vencido-0003', 'c4000000-0000-4000-8000-000000000083')$$, '22023', 'convite_invalido', 'recusa convite vencido');
select throws_ok($$select public.aceitar_convite_da_conta_nova('token-com-conta-0002', 'c4000000-0000-4000-8000-000000000083')$$, '22023', 'convite_invalido', 'recusa o convite de outro e-mail');
select is(
  public.aceitar_convite_da_conta_nova('token-aberto-0001', 'c4000000-0000-4000-8000-000000000083'),
  'ea000000-0000-4000-8000-000000000083'::uuid,
  'a conta nova entra no escritório do convite'
);
select is(
  (select papel::text || ' ' || nome_exibicao from public.membro where usuario_id = 'c4000000-0000-4000-8000-000000000083'),
  'analista Pessoa Nova',
  'com o papel do convite e o nome que a pessoa digitou'
);
select isnt((select aceito_em from public.convite where id = '1c000000-0000-4000-8000-000000000001'), null, 'o convite fica marcado como usado');
select is((select count(*)::int from public.convite_para_cadastro('token-aberto-0001')), 0, 'depois de usado, o link não mostra mais o convite');
select throws_ok($$select public.aceitar_convite_da_conta_nova('token-aberto-0001', 'c4000000-0000-4000-8000-000000000083')$$, '22023', 'convite_invalido', 'o link vale uma vez só');

-- ---------- quem já tem conta segue aceitando com a sessão ----------
set local request.jwt.claims = '{"sub":"c1000000-0000-4000-8000-000000000083","role":"authenticated"}';
set local role authenticated;
select is(public.aceitar_convite('token-com-conta-0002'), 'ea000000-0000-4000-8000-000000000083'::uuid, 'aceitar_convite continua valendo para quem já tem conta');
select throws_ok($$select public.aceitar_convite('token-com-conta-0002')$$, '22023', 'convite_invalido', 'e também vale uma vez só');
reset role;

select * from finish();
rollback;
