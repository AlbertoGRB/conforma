-- Enquadramento do cliente: Lucro Real, Lucro Presumido, Real ou Presumido a definir, Simples,
-- Simples híbrido e MEI. O regime continua existindo (análise, avisos e relatório leem só ele) e o
-- banco mantém os dois coerentes: quem escreve o enquadramento acerta o regime, e quem escreve só o
-- regime (CNPJ, XML, versões antigas) ganha o enquadramento padrão.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000084', 'authenticated', 'authenticated', 'dono-84@teste.local', now(), '{"nome":"Dono"}');
insert into public.escritorio (id, cnpj, nome) values
  ('ea000000-0000-4000-8000-000000000084', '91000084000119', 'Escritorio Enquadramento');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000084', 'a1000000-0000-4000-8000-000000000084', 'dono', 'Dono');

-- ---------- o tipo ----------
select is(
  enum_range(null::public.enquadramento_cliente)::text[],
  array['lucro_real', 'lucro_presumido', 'real_ou_presumido', 'simples', 'simples_hibrido', 'mei'],
  'os seis enquadramentos, na ordem da tela'
);

-- ---------- quem escreve só o regime ganha o enquadramento padrão ----------
insert into public.cliente (id, escritorio_id, cnpj, razao_social, regime, origem) values
  ('c4000000-0000-4000-8000-000000000001', 'ea000000-0000-4000-8000-000000000084', '91084000010135', 'Regular Sem Detalhe', 'regular', 'cnpj'),
  ('c4000000-0000-4000-8000-000000000002', 'ea000000-0000-4000-8000-000000000084', '91084000020106', 'Simples Pelo Cnpj', 'simples', 'cnpj'),
  ('c4000000-0000-4000-8000-000000000003', 'ea000000-0000-4000-8000-000000000084', '91084000030160', 'Mei Pelo Cnpj', 'mei', 'cnpj'),
  ('c4000000-0000-4000-8000-000000000004', 'ea000000-0000-4000-8000-000000000084', '91084000040123', 'Sem Regime', null, 'manual');

select is((select enquadramento::text from public.cliente where id = 'c4000000-0000-4000-8000-000000000001'), 'real_ou_presumido', 'regular sem detalhe vira Real ou Presumido a definir');
select is((select enquadramento::text from public.cliente where id = 'c4000000-0000-4000-8000-000000000002'), 'simples', 'simples vira Simples Nacional (DAS)');
select is((select enquadramento::text from public.cliente where id = 'c4000000-0000-4000-8000-000000000003'), 'mei', 'mei vira MEI');
select is((select enquadramento from public.cliente where id = 'c4000000-0000-4000-8000-000000000004'), null, 'sem regime fica sem enquadramento');

-- ---------- quem escreve o enquadramento acerta o regime ----------
insert into public.cliente (id, escritorio_id, cnpj, razao_social, enquadramento, origem) values
  ('c4000000-0000-4000-8000-000000000005', 'ea000000-0000-4000-8000-000000000084', '91084000050196', 'Presumido Escolhido', 'lucro_presumido', 'manual'),
  ('c4000000-0000-4000-8000-000000000006', 'ea000000-0000-4000-8000-000000000084', '91084000060159', 'Hibrido Escolhido', 'simples_hibrido', 'manual');

select is((select regime::text from public.cliente where id = 'c4000000-0000-4000-8000-000000000005'), 'regular', 'Lucro Presumido é regime regular');
select is((select regime::text from public.cliente where id = 'c4000000-0000-4000-8000-000000000006'), 'simples', 'Simples híbrido continua no regime Simples');

-- No cadastro, o enquadramento manda: um regime que não combina é corrigido por ele.
insert into public.cliente (id, escritorio_id, cnpj, razao_social, regime, enquadramento, origem) values
  ('c4000000-0000-4000-8000-000000000007', 'ea000000-0000-4000-8000-000000000084', '91084000070111', 'Real Com Regime Errado', 'simples', 'lucro_real', 'manual');
select is((select regime::text from public.cliente where id = 'c4000000-0000-4000-8000-000000000007'), 'regular', 'no cadastro, o enquadramento corrige o regime');

-- ---------- edição pelo dono, com as permissões da sessão ----------
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000084","role":"authenticated"}';
set local role authenticated;

update public.cliente set enquadramento = 'lucro_real' where id = 'c4000000-0000-4000-8000-000000000002';
select is(
  (select regime::text || '/' || enquadramento::text from public.cliente where id = 'c4000000-0000-4000-8000-000000000002'),
  'regular/lucro_real',
  'trocar o enquadramento de Simples para Lucro Real leva o regime junto'
);

update public.cliente set regime = 'simples' where id = 'c4000000-0000-4000-8000-000000000005';
select is(
  (select regime::text || '/' || enquadramento::text from public.cliente where id = 'c4000000-0000-4000-8000-000000000005'),
  'simples/simples',
  'trocar só o regime leva o enquadramento ao padrão do regime novo'
);

update public.cliente set razao_social = 'Hibrido Renomeado' where id = 'c4000000-0000-4000-8000-000000000006';
select is((select enquadramento::text from public.cliente where id = 'c4000000-0000-4000-8000-000000000006'), 'simples_hibrido', 'mudar outro campo não mexe no enquadramento');

update public.cliente set enquadramento = null where id = 'c4000000-0000-4000-8000-000000000006';
select is(
  (select coalesce(regime::text, '-') || '/' || coalesce(enquadramento::text, '-') from public.cliente where id = 'c4000000-0000-4000-8000-000000000006'),
  '-/-',
  'apagar o enquadramento deixa o cliente sem regime informado'
);

reset role;

-- ---------- a regra também vale sem o gatilho ----------
alter table public.cliente disable trigger cliente_enquadramento;
select throws_ok(
  $$insert into public.cliente (escritorio_id, cnpj, razao_social, regime, enquadramento, origem)
    values ('ea000000-0000-4000-8000-000000000084', '91084000080184', 'Incoerente', 'mei', 'lucro_real', 'manual')$$,
  '23514',
  null,
  'a restrição recusa regime e enquadramento que não combinam'
);
select throws_ok(
  $$insert into public.cliente (escritorio_id, cnpj, razao_social, regime, enquadramento, origem)
    values ('ea000000-0000-4000-8000-000000000084', '91084000080184', 'Sem Enquadramento', 'simples', null, 'manual')$$,
  '23514',
  null,
  'a restrição recusa regime sem enquadramento'
);
alter table public.cliente enable trigger cliente_enquadramento;

select is(
  has_function_privilege('authenticated', 'privado.coerencia_do_enquadramento()', 'execute'),
  false,
  'a função do gatilho não é chamável pela sessão'
);

select * from finish();
rollback;
