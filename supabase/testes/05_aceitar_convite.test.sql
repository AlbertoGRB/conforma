-- aceitar_convite: recusa token inexistente, vencido, cancelado, usado, de outro e-mail e sem sessão.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'dono-a@teste.local', now(), '{"nome":"Dono A"}'),
  ('00000000-0000-0000-0000-000000000000', 'c1000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'Convidado@Teste.Local', now(), '{"nome":"Pessoa Convidada"}'),
  ('00000000-0000-0000-0000-000000000000', 'c2000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'outro@teste.local', now(), '{"nome":"Outra Pessoa"}'),
  ('00000000-0000-0000-0000-000000000000', 'c3000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'naoconfirmado@teste.local', null, '{"nome":"Sem Confirmar"}');

insert into public.escritorio (id, cnpj, nome) values
  ('ea000000-0000-4000-8000-000000000001', '91000001000191', 'Escritorio A'),
  ('eb000000-0000-4000-8000-000000000001', '91000002000136', 'Escritorio B');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'dono', 'Dono A');

-- token_hash = sha256 hexadecimal do token enviado por e-mail
insert into public.convite (id, escritorio_id, email, papel, token_hash, expira_em, aceito_em, cancelado_em) values
  ('1a000000-0000-4000-8000-000000000001', 'ea000000-0000-4000-8000-000000000001', 'convidado@teste.local', 'analista',
    encode(sha256(convert_to('token-valido-0001', 'UTF8')), 'hex'), now() + interval '7 days', null, null),
  ('1a000000-0000-4000-8000-000000000002', 'ea000000-0000-4000-8000-000000000001', 'convidado@teste.local', 'analista',
    encode(sha256(convert_to('token-vencido-0002', 'UTF8')), 'hex'), now() - interval '1 minute', null, null),
  ('1a000000-0000-4000-8000-000000000003', 'ea000000-0000-4000-8000-000000000001', 'convidado@teste.local', 'analista',
    encode(sha256(convert_to('token-cancelado-0003', 'UTF8')), 'hex'), now() + interval '7 days', null, now()),
  ('1a000000-0000-4000-8000-000000000004', 'ea000000-0000-4000-8000-000000000001', 'convidado@teste.local', 'analista',
    encode(sha256(convert_to('token-usado-0004', 'UTF8')), 'hex'), now() + interval '7 days', now(), null),
  ('1a000000-0000-4000-8000-000000000005', 'eb000000-0000-4000-8000-000000000001', 'convidado@teste.local', 'leitura',
    encode(sha256(convert_to('token-de-b-0005', 'UTF8')), 'hex'), now() + interval '7 days', null, null),
  ('1a000000-0000-4000-8000-000000000006', 'ea000000-0000-4000-8000-000000000001', 'naoconfirmado@teste.local', 'leitura',
    encode(sha256(convert_to('token-sem-confirmar-0006', 'UTF8')), 'hex'), now() + interval '7 days', null, null);

-- ---------- recusas ----------
set local request.jwt.claims = '{"sub":"c1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;

select throws_ok($$select public.aceitar_convite('token-que-nao-existe')$$, '22023', 'convite_invalido', 'recusa token inexistente');
select throws_ok($$select public.aceitar_convite('')$$, '22023', 'convite_invalido', 'recusa token vazio');
select throws_ok($$select public.aceitar_convite(null)$$, '22023', 'convite_invalido', 'recusa token nulo');
select throws_ok($$select public.aceitar_convite('token-vencido-0002')$$, '22023', 'convite_invalido', 'recusa convite vencido');
select throws_ok($$select public.aceitar_convite('token-cancelado-0003')$$, '22023', 'convite_invalido', 'recusa convite cancelado');
select throws_ok($$select public.aceitar_convite('token-usado-0004')$$, '22023', 'convite_invalido', 'recusa convite já usado');
select throws_ok($$select public.aceitar_convite('TOKEN-VALIDO-0001')$$, '22023', 'convite_invalido', 'o token diferencia maiúscula de minúscula');
select is((select count(*)::int from public.membro where usuario_id = 'c1000000-0000-4000-8000-000000000001'), 0, 'nenhuma recusa criou vínculo');

-- e-mail diferente
reset role;
set local request.jwt.claims = '{"sub":"c2000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select throws_ok($$select public.aceitar_convite('token-valido-0001')$$, '22023', 'convite_invalido', 'recusa conta com outro e-mail');

-- e-mail não confirmado
reset role;
set local request.jwt.claims = '{"sub":"c3000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select throws_ok($$select public.aceitar_convite('token-sem-confirmar-0006')$$, '22023', 'convite_invalido', 'recusa conta com e-mail não confirmado');

-- sem sessão e anon
reset role;
set local request.jwt.claims = '{"role":"authenticated"}';
set local role authenticated;
select throws_ok($$select public.aceitar_convite('token-valido-0001')$$, '28000', 'sem_sessao', 'sem usuário na sessão não aceita');
reset role;
set local role anon;
select throws_ok($$select public.aceitar_convite('token-valido-0001')$$, '42501', null, 'anon não executa aceitar_convite');

-- ---------- aceite ----------
reset role;
set local request.jwt.claims = '{"sub":"c1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;

select is(public.aceitar_convite('token-valido-0001'), 'ea000000-0000-4000-8000-000000000001'::uuid, 'aceita o convite certo e devolve o escritório');
select is((select papel::text from public.membro where usuario_id = 'c1000000-0000-4000-8000-000000000001'), 'analista', 'entra com o papel do convite');
select is((select nome_exibicao from public.membro where usuario_id = 'c1000000-0000-4000-8000-000000000001'), 'Pessoa Convidada', 'o nome vem do cadastro da conta');
select is((select count(*)::int from public.membro where usuario_id = 'c1000000-0000-4000-8000-000000000001'), 1, 'entra só no escritório do convite');
select is((select count(*)::int from public.escritorio), 1, 'e enxerga só esse escritório');
select throws_ok($$select public.aceitar_convite('token-valido-0001')$$, '22023', 'convite_invalido', 'o mesmo convite não vale duas vezes');

reset role;
select isnt((select aceito_em from public.convite where id = '1a000000-0000-4000-8000-000000000001'), null, 'o convite fica marcado como aceito');
select is((select count(*)::int from public.evento_auditoria where acao = 'convite.aceito' and alvo_id = '1a000000-0000-4000-8000-000000000001'), 1, 'o aceite gera evento de auditoria');

-- convite para quem já é membro
insert into public.convite (id, escritorio_id, email, papel, token_hash, expira_em) values
  ('1a000000-0000-4000-8000-000000000007', 'ea000000-0000-4000-8000-000000000001', 'convidado@teste.local', 'dono',
    encode(sha256(convert_to('token-repetido-0007', 'UTF8')), 'hex'), now() + interval '7 days');
set local request.jwt.claims = '{"sub":"c1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select throws_ok($$select public.aceitar_convite('token-repetido-0007')$$, '23505', 'ja_e_membro', 'quem já é membro não sobe de papel por um segundo convite');
select is((select papel::text from public.membro where usuario_id = 'c1000000-0000-4000-8000-000000000001' and escritorio_id = 'ea000000-0000-4000-8000-000000000001'), 'analista', 'o papel segue o mesmo');

-- o token em claro não aparece em lugar nenhum legível
select throws_ok($$select token_hash from public.convite$$, '42501', null, 'o hash não é legível por authenticated');

-- a mesma pessoa pode ser convidada por outro escritório (N:N), com o papel de lá
select is(public.aceitar_convite('token-de-b-0005'), 'eb000000-0000-4000-8000-000000000001'::uuid, 'a pessoa aceita também o convite de outro escritório');
select is((select papel::text from public.membro where usuario_id = 'c1000000-0000-4000-8000-000000000001' and escritorio_id = 'eb000000-0000-4000-8000-000000000001'), 'leitura', 'com o papel do convite de lá');

select * from finish();
rollback;
