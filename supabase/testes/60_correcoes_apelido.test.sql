-- Correção da revisão da onda 2: o apelido novo do e-mail de entrada tem 8 caracteres hex de sufixo.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into public.escritorio (id, cnpj, nome) values ('ea600000-0000-4000-8000-000000000001', '91000001000191', 'Contábil Sessenta');

select matches((select apelido from public.config_entrada where escritorio_id = 'ea600000-0000-4000-8000-000000000001'), '^contabil-sessenta-[0-9a-f]{8}$', 'o escritório novo nasce com 8 caracteres de sufixo');
select matches(privado.apelido_novo('!!'), '^escritorio-[0-9a-f]{8}$', 'o apelido sem base também leva 8 caracteres');
select is(length(privado.apelido_novo(repeat('a', 80))) <= 62, true, 'o apelido mais longo ainda cabe no formato da tabela (62)');
select is(
  (select count(distinct privado.apelido_novo('mesmo nome'))::int from generate_series(1, 50)),
  50,
  'cinquenta apelidos do mesmo nome saem diferentes'
);

select * from finish();
rollback;
