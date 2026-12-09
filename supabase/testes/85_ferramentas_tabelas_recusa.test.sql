-- Spec 009 · As tabelas de classificação: anon e authenticated não leem nem escrevem direto.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

set local role service_role;
select public.trocar_tabelas_do_motor(
  '{"chave":"t85|V1|2026-11-09","versaoApp":"t85","versaoDb":"V1","dataVersaoDb":"2026-11-09","descricaoVersaoDb":"Teste","dataReferencia":"2026-12-03"}',
  '[{"codigo":"000001","cst":"000","cstDescricao":"Tributação integral","descricao":"Situações tributadas integralmente","tipoAliquota":"Padrão","nomenclatura":"NBS ou NCM","tratamento":"Tributação integral","reducaoCbs":0,"reducaoIbsUf":0,"reducaoIbsMun":0,"documentos":["NFS-e"],"atualizadaEm":"2026-10-01","fundamentacao":[],"todasNbs":true}]',
  '[{"ncm":"22030000","descricao":"Bebidas não alcoólicas"}]',
  '[{"nbs":"101011100","descricao":"Construção de edificações"}]',
  '[]'
);
select is((select count(*)::int from public.classificacao_tributaria), 1, 'o worker (service_role) lê o que gravou');
reset role;

select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relname in ('classificacao_versao', 'classificacao_tributaria', 'classificacao_ncm', 'classificacao_nbs', 'classificacao_nbs_vinculo')
    and c.relrowsecurity), 5, 'as cinco tabelas têm RLS ligada');
select is((select count(*)::int from pg_policies where schemaname = 'public' and tablename like 'classificacao\_%'), 0, 'e nenhuma política: ninguém lê por RLS');

/* ---------- anon ---------- */
set local role anon;
select throws_ok($$select * from public.classificacao_tributaria$$, '42501', null, 'anon não lê a classificação direto');
select throws_ok($$select * from public.classificacao_ncm$$, '42501', null, 'anon não lê o NCM direto');
select throws_ok($$select * from public.classificacao_nbs$$, '42501', null, 'anon não lê a NBS direto');
select throws_ok($$select * from public.classificacao_nbs_vinculo$$, '42501', null, 'anon não lê o vínculo direto');
select throws_ok($$select * from public.classificacao_versao$$, '42501', null, 'anon não lê a versão direto');
select throws_ok($$insert into public.classificacao_ncm (ncm, descricao) values ('11111111', 'x')$$, '42501', null, 'anon não insere');
select throws_ok($$update public.classificacao_tributaria set descricao = 'x' where true$$, '42501', null, 'anon não altera');
select throws_ok($$delete from public.classificacao_nbs where true$$, '42501', null, 'anon não apaga');
reset role;

/* ---------- authenticated (uma pessoa logada também não lê a tabela direto) ---------- */
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000085","role":"authenticated"}';
set local role authenticated;
select throws_ok($$select * from public.classificacao_tributaria$$, '42501', null, 'authenticated não lê a classificação direto');
select throws_ok($$select * from public.classificacao_ncm$$, '42501', null, 'authenticated não lê o NCM direto');
select throws_ok($$insert into public.classificacao_nbs (nbs, descricao) values ('111111111', 'x')$$, '42501', null, 'authenticated não insere');
select throws_ok($$update public.classificacao_versao set chave = 'x' where true$$, '42501', null, 'authenticated não altera a versão');
select throws_ok($$delete from public.classificacao_nbs_vinculo where true$$, '42501', null, 'authenticated não apaga');
reset role;

select * from finish();
rollback;
