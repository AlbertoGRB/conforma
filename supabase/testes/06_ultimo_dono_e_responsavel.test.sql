-- O escritório nunca fica sem dono; responsável e contato ficam dentro do próprio escritório.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'dono-a@teste.local', now(), '{"nome":"Dono A"}'),
  ('00000000-0000-0000-0000-000000000000', 'a2000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'analista-a@teste.local', now(), '{"nome":"Analista A"}'),
  ('00000000-0000-0000-0000-000000000000', 'a4000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'dono2-a@teste.local', now(), '{"nome":"Segundo Dono A"}'),
  ('00000000-0000-0000-0000-000000000000', 'b1000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'dono-b@teste.local', now(), '{"nome":"Dono B"}');

insert into public.escritorio (id, cnpj, nome) values
  ('ea000000-0000-4000-8000-000000000001', '91000001000191', 'Escritorio A'),
  ('eb000000-0000-4000-8000-000000000001', '91000002000136', 'Escritorio B');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'dono', 'Dono A'),
  ('ea000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'analista', 'Analista A'),
  ('eb000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', 'dono', 'Dono B');
insert into public.cliente (id, escritorio_id, cnpj, razao_social, origem, responsavel_id) values
  ('ca000000-0000-4000-8000-000000000001', 'ea000000-0000-4000-8000-000000000001', '91000003000180', 'Cliente A', 'manual', 'a2000000-0000-4000-8000-000000000001'),
  ('ca000000-0000-4000-8000-000000000002', 'ea000000-0000-4000-8000-000000000001', '91000004000125', 'Cliente A2', 'manual', null),
  ('cb000000-0000-4000-8000-000000000001', 'eb000000-0000-4000-8000-000000000001', '91000005000170', 'Cliente B', 'manual', null);

-- ---------- último dono ----------
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;

select throws_ok($$update public.membro set papel = 'analista' where usuario_id = 'a1000000-0000-4000-8000-000000000001'$$, 'P0001', 'ultimo_dono', 'não rebaixa o último dono');
select throws_ok($$delete from public.membro where usuario_id = 'a1000000-0000-4000-8000-000000000001'$$, 'P0001', 'ultimo_dono', 'não remove o último dono');

reset role;
select throws_ok($$update public.membro set papel = 'leitura' where usuario_id = 'a1000000-0000-4000-8000-000000000001'$$, 'P0001', 'ultimo_dono', 'nem o servidor rebaixa o último dono');
select is((select papel::text from public.membro where usuario_id = 'a1000000-0000-4000-8000-000000000001'), 'dono', 'o dono segue dono');

-- promover um segundo dono libera a saída do primeiro
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select lives_ok($$update public.membro set papel = 'dono' where usuario_id = 'a2000000-0000-4000-8000-000000000001'$$, 'dono promove o analista a dono');
select lives_ok($$update public.membro set papel = 'leitura' where usuario_id = 'a1000000-0000-4000-8000-000000000001'$$, 'com outro dono, o primeiro pode ser rebaixado');

-- agora o analista promovido é o único dono
reset role;
set local request.jwt.claims = '{"sub":"a2000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select throws_ok($$delete from public.membro where usuario_id = 'a2000000-0000-4000-8000-000000000001'$$, 'P0001', 'ultimo_dono', 'o novo único dono também não sai');
select throws_ok($$update public.membro set papel = 'analista' where usuario_id = 'a2000000-0000-4000-8000-000000000001'$$, 'P0001', 'ultimo_dono', 'nem se rebaixa');

-- dois donos tentando sair no mesmo comando: o comando inteiro falha
reset role;
update public.membro set papel = 'dono' where usuario_id = 'a1000000-0000-4000-8000-000000000001';
select throws_ok($$update public.membro set papel = 'leitura' where escritorio_id = 'ea000000-0000-4000-8000-000000000001' and papel = 'dono'$$, 'P0001', 'ultimo_dono', 'rebaixar todos os donos de uma vez é recusado');

-- apagar o escritório inteiro não é barrado pela regra
select lives_ok($$delete from public.escritorio where id = 'eb000000-0000-4000-8000-000000000001'$$, 'apagar o escritório leva a equipe junto, mesmo com um dono só');
select is((select count(*)::int from public.membro where escritorio_id = 'eb000000-0000-4000-8000-000000000001'), 0, 'a equipe saiu na cascata');
select is((select count(*)::int from public.evento_auditoria where escritorio_id = 'eb000000-0000-4000-8000-000000000001'), 0, 'a trilha saiu na cascata');

-- ---------- responsável ----------
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select lives_ok($$update public.cliente set responsavel_id = 'a1000000-0000-4000-8000-000000000001' where id = 'ca000000-0000-4000-8000-000000000002'$$, 'responsável da mesma equipe entra');
select throws_ok($$update public.cliente set responsavel_id = 'b1000000-0000-4000-8000-000000000001' where id = 'ca000000-0000-4000-8000-000000000002'$$, '23503', null, 'responsável de outro escritório é recusado no update');
select throws_ok($$insert into public.cliente (escritorio_id, cnpj, razao_social, origem, responsavel_id) values ('ea000000-0000-4000-8000-000000000001', '12ABC34501DE35', 'Novo', 'manual', 'b1000000-0000-4000-8000-000000000001')$$, '23503', null, 'responsável de outro escritório é recusado no insert');
select throws_ok($$update public.cliente set responsavel_id = 'a4000000-0000-4000-8000-000000000001' where id = 'ca000000-0000-4000-8000-000000000002'$$, '23503', null, 'responsável que nem é da equipe é recusado');

-- sair da equipe só limpa o campo do responsável
reset role;
select lives_ok($$delete from public.membro where usuario_id = 'a2000000-0000-4000-8000-000000000001'$$, 'remover quem é responsável de cliente');
select is((select responsavel_id from public.cliente where id = 'ca000000-0000-4000-8000-000000000001'), null, 'o responsável do cliente fica vazio');
select is((select escritorio_id from public.cliente where id = 'ca000000-0000-4000-8000-000000000001'), 'ea000000-0000-4000-8000-000000000001'::uuid, 'e o cliente continua no escritório');

-- ---------- contato precisa ser do mesmo escritório do cliente ----------
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select throws_ok($$insert into public.contato_cliente (escritorio_id, cliente_id, nome) values ('ea000000-0000-4000-8000-000000000001', 'cb000000-0000-4000-8000-000000000001', 'Contato de cliente alheio')$$, '23503', null, 'contato não se pendura em cliente de outro escritório');
select lives_ok($$insert into public.contato_cliente (escritorio_id, cliente_id, nome) values ('ea000000-0000-4000-8000-000000000001', 'ca000000-0000-4000-8000-000000000001', 'Contato')$$, 'contato do próprio cliente entra');
reset role;
select lives_ok($$delete from public.cliente where id = 'ca000000-0000-4000-8000-000000000001'$$, 'excluir o cliente...');
select is((select count(*)::int from public.contato_cliente where cliente_id = 'ca000000-0000-4000-8000-000000000001'), 0, '...leva os contatos junto');

select * from finish();
rollback;
