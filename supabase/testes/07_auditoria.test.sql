-- Auditoria: grava quem fez o quê, só com IDs e nomes de campo, e só aceita inclusão.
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
  ('00000000-0000-0000-0000-000000000000', 'b1000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'dono-b@teste.local', now(), '{"nome":"Dono B"}');

reset role;
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;

select lives_ok($$select public.criar_escritorio('91000001000191', 'Nome Sigiloso do Escritorio', 'Dono A')$$, 'cria o escritório');

-- tudo abaixo roda como o dono, sem nunca tocar a tabela de auditoria
select lives_ok($$insert into public.aceite_termos (escritorio_id, usuario_id, documento, versao)
  select id, 'a1000000-0000-4000-8000-000000000001', 'dpa', '2026-11' from public.escritorio$$, 'aceita o DPA');
select lives_ok($$update public.escritorio set nome = 'Nome Novo Sigiloso', cor_marca = '#112233'$$, 'altera o escritório');
select lives_ok($$insert into public.convite (escritorio_id, email, papel, token_hash, expira_em, criado_por)
  select id, 'segredo@teste.local', 'analista', 'hash-1', now() + interval '7 days', 'a1000000-0000-4000-8000-000000000001' from public.escritorio$$, 'convida');
select lives_ok($$update public.convite set cancelado_em = now()$$, 'cancela o convite');
select lives_ok($$insert into public.cliente (escritorio_id, cnpj, razao_social, origem)
  select id, '91000003000180', 'Razao Social Sigilosa', 'manual' from public.escritorio$$, 'cria cliente');
select lives_ok($$update public.cliente set razao_social = 'Outra Razao Sigilosa', uf = 'SP'$$, 'altera cliente');
select lives_ok($$update public.cliente set situacao = 'arquivado'$$, 'arquiva cliente');
select lives_ok($$insert into public.contato_cliente (escritorio_id, cliente_id, nome, telefone, email)
  select escritorio_id, id, 'Pessoa Sigilosa', '+5511900000001', 'pessoa@sigilo.test' from public.cliente$$, 'cria contato');
select lives_ok($$update public.contato_cliente set telefone = '+5511900000002'$$, 'altera contato');
select lives_ok($$delete from public.contato_cliente$$, 'apaga contato');
select lives_ok($$delete from public.cliente$$, 'exclui cliente');

reset role;
-- um segundo membro para mexer na equipe (como o servidor; sem usuário na sessão)
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao)
  select id, 'a2000000-0000-4000-8000-000000000001', 'analista', 'Analista A' from public.escritorio;
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select lives_ok($$update public.membro set papel = 'leitura' where usuario_id = 'a2000000-0000-4000-8000-000000000001'$$, 'muda o papel');
select lives_ok($$delete from public.membro where usuario_id = 'a2000000-0000-4000-8000-000000000001'$$, 'remove o membro');

-- ---------- o que foi gravado ----------
select is(
  array(select acao from public.evento_auditoria order by id),
  array['escritorio.criado', 'termos.aceitos', 'escritorio.alterado', 'convite.criado', 'convite.cancelado',
        'cliente.criado', 'cliente.alterado', 'cliente.arquivado', 'contato.criado', 'contato.alterado',
        'contato.excluido', 'cliente.excluido', 'membro.papel_alterado', 'membro.removido'],
  'cada ação da lista congelada gerou o seu evento, na ordem');

select is((select count(distinct usuario_id)::int from public.evento_auditoria), 1, 'todos os eventos têm uma pessoa só...');
select is((select usuario_id from public.evento_auditoria limit 1), 'a1000000-0000-4000-8000-000000000001'::uuid, '...a que estava na sessão');

select is((select detalhes from public.evento_auditoria where acao = 'escritorio.alterado'),
  '{"campos": ["cor_marca", "nome"]}'::jsonb, 'alteração grava só os nomes dos campos');
select is((select detalhes from public.evento_auditoria where acao = 'cliente.alterado'),
  '{"campos": ["razao_social", "uf"]}'::jsonb, 'alteração de cliente grava só os nomes dos campos');
select is((select detalhes ->> 'cliente_id' from public.evento_auditoria where acao = 'contato.criado'),
  (select alvo_id::text from public.evento_auditoria where acao = 'cliente.criado'), 'contato guarda o ID do cliente...');
select is((select detalhes - 'cliente_id' from public.evento_auditoria where acao = 'contato.criado'),
  '{}'::jsonb, '...e mais nada');
select is((select detalhes from public.evento_auditoria where acao = 'membro.papel_alterado'),
  '{"campos": ["papel"]}'::jsonb, 'troca de papel grava só o nome do campo');

select is(
  (select count(*)::int from public.evento_auditoria e
    where e.detalhes::text ~* '(sigilos|sigilo\.test|segredo|91000003000180|\+55119|teste\.local)'),
  0, 'nenhum valor pessoal (nome, CNPJ, telefone, e-mail) aparece nos detalhes');

select is((select alvo_id from public.evento_auditoria where acao = 'membro.removido'),
  'a2000000-0000-4000-8000-000000000001'::uuid, 'o alvo de membro é o usuário');

-- ---------- só inclusão ----------
select throws_ok($$update public.evento_auditoria set acao = 'x'$$, '42501', null, 'authenticated não altera evento');
select throws_ok($$delete from public.evento_auditoria$$, '42501', null, 'authenticated não apaga evento');
select throws_ok($$insert into public.evento_auditoria (escritorio_id, acao, alvo_tipo) select id, 'forjado', 'x' from public.escritorio$$, '42501', null, 'authenticated não forja evento');

reset role;
set local role service_role;
select throws_ok($$update public.evento_auditoria set acao = 'x'$$, '42501', null, 'service_role não altera evento');
select throws_ok($$delete from public.evento_auditoria$$, '42501', null, 'service_role não apaga evento');
select throws_ok($$truncate public.evento_auditoria$$, '42501', null, 'service_role não esvazia a trilha');
select cmp_ok((select count(*)::int from public.evento_auditoria), '>', 0, 'service_role lê a trilha');

reset role;
set local role anon;
select throws_ok($$select * from public.evento_auditoria$$, '42501', null, 'anon não lê a trilha');

-- ---------- leitura da trilha ----------
reset role;
set local request.jwt.claims = '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.evento_auditoria), 0, 'quem é de outro escritório não lê a trilha');

select * from finish();
rollback;
