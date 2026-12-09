-- 008: situacao_da_conta confere com a tabela de datas do domínio (teste de 14 dias, atraso, 7 dias de tolerância).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'dono-a@teste.local', now(), '{}'),
  ('00000000-0000-0000-0000-000000000000', 'b1000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'dono-b@teste.local', now(), '{}');
insert into public.escritorio (id, cnpj, nome) values
  ('ea000000-0000-4000-8000-000000000001', '91000001000191', 'Escritorio A'),
  ('eb000000-0000-4000-8000-000000000001', '91000002000136', 'Escritorio B');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'dono', 'Dono A'),
  ('eb000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', 'dono', 'Dono B');

-- o gatilho já abriu o teste; o escritório B fica de fora das mudanças abaixo
select is(privado.situacao_da_conta('ea000000-0000-4000-8000-000000000001')::text, 'teste', 'recém-criado: teste');

update public.assinatura set teste_ate = now() + interval '1 minute' where escritorio_id = 'ea000000-0000-4000-8000-000000000001';
select is(privado.situacao_da_conta('ea000000-0000-4000-8000-000000000001')::text, 'teste', 'faltando 1 minuto: ainda teste');

update public.assinatura set teste_ate = now() - interval '1 minute' where escritorio_id = 'ea000000-0000-4000-8000-000000000001';
select is(privado.situacao_da_conta('ea000000-0000-4000-8000-000000000001')::text, 'suspensa', 'teste que acabou: só leitura');

-- conta paga, com fatura em aberto em datas diferentes (dia civil de Brasília)
update public.assinatura set situacao = 'ativa', teste_ate = now() - interval '30 days'
  where escritorio_id = 'ea000000-0000-4000-8000-000000000001';
create temporary table hoje_sp as select (now() at time zone 'America/Sao_Paulo')::date as dia;

insert into public.cobranca (escritorio_id, asaas_id, valor_centavos, vencimento, situacao, link_fatura)
values ('ea000000-0000-4000-8000-000000000001', 'pay_a', 9900, (select dia + 5 from hoje_sp), 'pendente', 'https://x');
select is(privado.situacao_da_conta('ea000000-0000-4000-8000-000000000001')::text, 'ativa', 'fatura a vencer: ativa');

update public.cobranca set vencimento = (select dia from hoje_sp) where asaas_id = 'pay_a';
select is(privado.situacao_da_conta('ea000000-0000-4000-8000-000000000001')::text, 'ativa', 'vence hoje: ativa');

update public.cobranca set vencimento = (select dia - 1 from hoje_sp), situacao = 'vencida' where asaas_id = 'pay_a';
select is(privado.situacao_da_conta('ea000000-0000-4000-8000-000000000001')::text, 'atrasada', '1 dia de atraso: atrasada');

update public.cobranca set vencimento = (select dia - 7 from hoje_sp) where asaas_id = 'pay_a';
select is(privado.situacao_da_conta('ea000000-0000-4000-8000-000000000001')::text, 'atrasada', '7 dias de atraso: ainda atrasada');

update public.cobranca set vencimento = (select dia - 8 from hoje_sp) where asaas_id = 'pay_a';
select is(privado.situacao_da_conta('ea000000-0000-4000-8000-000000000001')::text, 'suspensa', '8 dias de atraso: suspensa');

update public.cobranca set situacao = 'paga', paga_em = now() where asaas_id = 'pay_a';
select is(privado.situacao_da_conta('ea000000-0000-4000-8000-000000000001')::text, 'ativa', 'fatura paga: volta a ativa');

-- a fatura em aberto conta; estornada e paga não
insert into public.cobranca (escritorio_id, asaas_id, valor_centavos, vencimento, situacao, link_fatura)
values
  ('ea000000-0000-4000-8000-000000000001', 'pay_b', 9900, (select dia - 3 from hoje_sp), 'vencida', 'https://x'),
  ('ea000000-0000-4000-8000-000000000001', 'pay_c', 9900, (select dia - 20 from hoje_sp), 'estornada', 'https://x');
select is(privado.situacao_da_conta('ea000000-0000-4000-8000-000000000001')::text, 'atrasada',
  'cobrança estornada ou paga não conta como aberta');

-- suspensa só sai por pagamento confirmado
update public.assinatura set situacao = 'suspensa' where escritorio_id = 'ea000000-0000-4000-8000-000000000001';
update public.cobranca set situacao = 'paga' where escritorio_id = 'ea000000-0000-4000-8000-000000000001';
select is(privado.situacao_da_conta('ea000000-0000-4000-8000-000000000001')::text, 'suspensa',
  'suspensa continua suspensa até o worker confirmar o pagamento');

-- cancelamento
update public.assinatura set situacao = 'cancelada', cancelada_em = now() - interval '1 day'
  where escritorio_id = 'ea000000-0000-4000-8000-000000000001';
select is(privado.situacao_da_conta('ea000000-0000-4000-8000-000000000001')::text, 'cancelada', 'cancelada');

update public.assinatura set situacao = 'ativa', cancelada_em = now() + interval '5 days'
  where escritorio_id = 'ea000000-0000-4000-8000-000000000001';
select is(privado.situacao_da_conta('ea000000-0000-4000-8000-000000000001')::text, 'ativa',
  'cancelamento marcado para o futuro ainda não vale');

select is(privado.situacao_da_conta('ea000000-0000-4000-8000-0000000000ff'), null,
  'escritório sem assinatura devolve nulo (a aplicação trata como erro)');

-- a versão pública só responde sobre o próprio escritório
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select is(public.situacao_da_conta('ea000000-0000-4000-8000-000000000001')::text, 'ativa', 'dono consulta a própria conta');
reset role;
set local request.jwt.claims = '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select throws_ok($$select public.situacao_da_conta('ea000000-0000-4000-8000-000000000001')$$, '42501', null,
  'quem é de fora não consulta a conta dos outros');
reset role;
set local role anon;
select throws_ok($$select public.situacao_da_conta('ea000000-0000-4000-8000-000000000001')$$, '42501', null, 'anon não executa');

reset role;
set local request.jwt.claims = '{"role":"service_role"}';
set local role service_role;
select is(public.situacao_da_conta('ea000000-0000-4000-8000-000000000001')::text, 'ativa', 'service_role consulta qualquer escritório');

select * from finish();
rollback;
