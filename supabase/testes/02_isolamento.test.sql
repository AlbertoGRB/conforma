-- Isolamento A x B: quem é do escritório A não lê, não cria, não altera e não apaga nada do B.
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
  ('00000000-0000-0000-0000-000000000000', 'b1000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'dono-b@teste.local', now(), '{"nome":"Dono B"}'),
  ('00000000-0000-0000-0000-000000000000', 'f1000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'forasteiro@teste.local', now(), '{"nome":"Forasteiro"}');

insert into public.escritorio (id, cnpj, nome) values
  ('ea000000-0000-4000-8000-000000000001', '91000001000191', 'Escritorio A'),
  ('eb000000-0000-4000-8000-000000000001', '91000002000136', 'Escritorio B');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'dono', 'Dono A'),
  ('eb000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', 'dono', 'Dono B');
insert into public.cliente (id, escritorio_id, cnpj, razao_social, origem) values
  ('ca000000-0000-4000-8000-000000000001', 'ea000000-0000-4000-8000-000000000001', '91000003000180', 'Cliente A', 'manual'),
  ('cb000000-0000-4000-8000-000000000001', 'eb000000-0000-4000-8000-000000000001', '91000004000125', 'Cliente B', 'manual');
insert into public.contato_cliente (id, escritorio_id, cliente_id, nome) values
  ('da000000-0000-4000-8000-000000000001', 'ea000000-0000-4000-8000-000000000001', 'ca000000-0000-4000-8000-000000000001', 'Contato A'),
  ('db000000-0000-4000-8000-000000000001', 'eb000000-0000-4000-8000-000000000001', 'cb000000-0000-4000-8000-000000000001', 'Contato B');
insert into public.convite (id, escritorio_id, email, papel, token_hash, expira_em) values
  ('1a000000-0000-4000-8000-000000000001', 'ea000000-0000-4000-8000-000000000001', 'novo-a@teste.local', 'analista', 'hash-a', now() + interval '7 days'),
  ('1b000000-0000-4000-8000-000000000001', 'eb000000-0000-4000-8000-000000000001', 'novo-b@teste.local', 'analista', 'hash-b', now() + interval '7 days');
insert into public.aceite_termos (escritorio_id, usuario_id, documento, versao) values
  ('ea000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'dpa', '1'),
  ('eb000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', 'dpa', '1');
insert into public.cache_cnpj (cnpj, dados, fonte) values ('91000005000170', '{}', 'teste');

-- Dono do A diante do que é do B
reset role;
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;

-- controle positivo: o que é do A aparece
select is((select count(*)::int from public.escritorio), 1, 'dono A vê só o próprio escritório');
select is((select count(*)::int from public.cliente), 1, 'dono A vê só o próprio cliente');

-- escritorio
select is((select count(*)::int from public.escritorio where id = 'eb000000-0000-4000-8000-000000000001'), 0, 'escritorio: A não lê B');
select is(testes.afetadas($$update public.escritorio set nome = 'invadido' where id = 'eb000000-0000-4000-8000-000000000001'$$), 0, 'escritorio: A não altera B');
select throws_ok($$insert into public.escritorio (cnpj, nome) values ('91000005000170', 'Fantasma')$$, '42501', null, 'escritorio: ninguém cria escritório direto na tabela');
select throws_ok($$delete from public.escritorio where id = 'eb000000-0000-4000-8000-000000000001'$$, '42501', null, 'escritorio: A não apaga B');

-- membro
select is((select count(*)::int from public.membro where escritorio_id = 'eb000000-0000-4000-8000-000000000001'), 0, 'membro: A não lê B');
select is(testes.afetadas($$update public.membro set papel = 'leitura' where escritorio_id = 'eb000000-0000-4000-8000-000000000001'$$), 0, 'membro: A não altera B');
select is(testes.afetadas($$delete from public.membro where escritorio_id = 'eb000000-0000-4000-8000-000000000001'$$), 0, 'membro: A não apaga B');
select throws_ok($$insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values ('eb000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'dono', 'Invasor')$$, '42501', null, 'membro: A não entra em B por conta própria');

-- convite
select is((select count(*)::int from public.convite where escritorio_id = 'eb000000-0000-4000-8000-000000000001'), 0, 'convite: A não lê B');
select is(testes.afetadas($$update public.convite set cancelado_em = now() where escritorio_id = 'eb000000-0000-4000-8000-000000000001'$$), 0, 'convite: A não altera B');
select throws_ok($$delete from public.convite where escritorio_id = 'eb000000-0000-4000-8000-000000000001'$$, '42501', null, 'convite: A não apaga B');
select throws_ok($$insert into public.convite (escritorio_id, email, papel, token_hash, expira_em, criado_por) values ('eb000000-0000-4000-8000-000000000001', 'x@teste.local', 'dono', 'h', now() + interval '7 days', 'a1000000-0000-4000-8000-000000000001')$$, '42501', null, 'convite: A não convida para B');

-- cliente
select is((select count(*)::int from public.cliente where escritorio_id = 'eb000000-0000-4000-8000-000000000001'), 0, 'cliente: A não lê B');
select is(testes.afetadas($$update public.cliente set razao_social = 'invadido' where escritorio_id = 'eb000000-0000-4000-8000-000000000001'$$), 0, 'cliente: A não altera B');
select is(testes.afetadas($$delete from public.cliente where escritorio_id = 'eb000000-0000-4000-8000-000000000001'$$), 0, 'cliente: A não apaga B');
select throws_ok($$insert into public.cliente (escritorio_id, cnpj, razao_social, origem) values ('eb000000-0000-4000-8000-000000000001', '91000005000170', 'Intruso', 'manual')$$, '42501', null, 'cliente: A não cria em B');
select throws_ok($$update public.cliente set escritorio_id = 'eb000000-0000-4000-8000-000000000001' where id = 'ca000000-0000-4000-8000-000000000001'$$, '42501', null, 'cliente: A não empurra o próprio cliente para B');

-- contato_cliente
select is((select count(*)::int from public.contato_cliente where escritorio_id = 'eb000000-0000-4000-8000-000000000001'), 0, 'contato: A não lê B');
select is(testes.afetadas($$update public.contato_cliente set nome = 'invadido' where escritorio_id = 'eb000000-0000-4000-8000-000000000001'$$), 0, 'contato: A não altera B');
select is(testes.afetadas($$delete from public.contato_cliente where escritorio_id = 'eb000000-0000-4000-8000-000000000001'$$), 0, 'contato: A não apaga B');
select throws_ok($$insert into public.contato_cliente (escritorio_id, cliente_id, nome) values ('eb000000-0000-4000-8000-000000000001', 'cb000000-0000-4000-8000-000000000001', 'Intruso')$$, '42501', null, 'contato: A não cria em B');

-- aceite_termos
select is((select count(*)::int from public.aceite_termos where escritorio_id = 'eb000000-0000-4000-8000-000000000001'), 0, 'aceite: A não lê B');
select throws_ok($$update public.aceite_termos set versao = '9'$$, '42501', null, 'aceite: ninguém altera');
select throws_ok($$delete from public.aceite_termos$$, '42501', null, 'aceite: ninguém apaga');
select throws_ok($$insert into public.aceite_termos (escritorio_id, usuario_id, documento, versao) values ('eb000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'dpa', '2')$$, '42501', null, 'aceite: A não aceita em nome de B');

-- evento_auditoria
select is((select count(*)::int from public.evento_auditoria where escritorio_id = 'eb000000-0000-4000-8000-000000000001'), 0, 'auditoria: A não lê a trilha de B');
select throws_ok($$insert into public.evento_auditoria (escritorio_id, acao, alvo_tipo) values ('eb000000-0000-4000-8000-000000000001', 'x', 'y')$$, '42501', null, 'auditoria: ninguém grava direto');

-- cache_cnpj é só do servidor
select throws_ok($$select * from public.cache_cnpj$$, '42501', null, 'cache_cnpj: authenticated não lê');
select throws_ok($$insert into public.cache_cnpj (cnpj, dados, fonte) values ('91000005000170', '{}', 'x')$$, '42501', null, 'cache_cnpj: authenticated não grava');

-- O B continua inteiro, visto de fora das políticas
reset role;
select is((select nome from public.escritorio where id = 'eb000000-0000-4000-8000-000000000001'), 'Escritorio B', 'o escritório B segue intacto');
select is((select count(*)::int from public.cliente where escritorio_id = 'eb000000-0000-4000-8000-000000000001'), 1, 'o cliente de B segue intacto');
select is((select count(*)::int from public.membro where escritorio_id = 'eb000000-0000-4000-8000-000000000001'), 1, 'a equipe de B segue intacta');

-- Dono do B diante do A (o caminho inverso)
set local request.jwt.claims = '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.cliente where escritorio_id = 'ea000000-0000-4000-8000-000000000001'), 0, 'inverso: B não lê cliente de A');
select is(testes.afetadas($$update public.cliente set razao_social = 'invadido' where escritorio_id = 'ea000000-0000-4000-8000-000000000001'$$), 0, 'inverso: B não altera cliente de A');
select is((select count(*)::int from public.contato_cliente where escritorio_id = 'ea000000-0000-4000-8000-000000000001'), 0, 'inverso: B não lê contato de A');
select is((select count(*)::int from public.convite where escritorio_id = 'ea000000-0000-4000-8000-000000000001'), 0, 'inverso: B não lê convite de A');
select is((select count(*)::int from public.membro where escritorio_id = 'ea000000-0000-4000-8000-000000000001'), 0, 'inverso: B não lê equipe de A');

-- Quem não é de escritório nenhum não vê nada
reset role;
set local request.jwt.claims = '{"sub":"f1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.escritorio) + (select count(*)::int from public.cliente)
        + (select count(*)::int from public.membro) + (select count(*)::int from public.contato_cliente)
        + (select count(*)::int from public.aceite_termos) + (select count(*)::int from public.evento_auditoria),
  0, 'quem não tem escritório não lê nada');

-- anon: nada
reset role;
set local role anon;
select throws_ok($$select * from public.escritorio$$, '42501', null, 'anon não lê escritorio');
select throws_ok($$select * from public.cliente$$, '42501', null, 'anon não lê cliente');
select throws_ok($$select * from public.membro$$, '42501', null, 'anon não lê membro');
select throws_ok($$select * from public.convite$$, '42501', null, 'anon não lê convite');
select throws_ok($$select * from public.contato_cliente$$, '42501', null, 'anon não lê contato');
select throws_ok($$select * from public.aceite_termos$$, '42501', null, 'anon não lê aceite');
select throws_ok($$select * from public.evento_auditoria$$, '42501', null, 'anon não lê auditoria');
select throws_ok($$select * from public.cache_cnpj$$, '42501', null, 'anon não lê cache_cnpj');
select throws_ok($$insert into public.cliente (escritorio_id, cnpj, razao_social, origem) values ('ea000000-0000-4000-8000-000000000001', '91000005000170', 'x', 'manual')$$, '42501', null, 'anon não escreve em cliente');

select * from finish();
rollback;
