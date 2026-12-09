-- Spec 009 · A troca das tabelas: só service_role executa, tabela vazia é recusada,
-- a mesma versão não duplica e a versão nova troca tudo ou nada.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create temp table amostra (nome text primary key, valor jsonb);
grant all on amostra to service_role, anon, authenticated;
insert into amostra values
  ('v1', '{"chave":"t86|V1|2026-11-09","versaoApp":"t86","versaoDb":"V1","dataVersaoDb":"2026-11-09","descricaoVersaoDb":"Primeira","dataReferencia":"2026-12-03"}'),
  ('v2', '{"chave":"t86|V2|2026-12-01","versaoApp":"t86","versaoDb":"V2","dataVersaoDb":"2026-12-01","descricaoVersaoDb":"Segunda","dataReferencia":"2026-12-04"}'),
  ('classes1', '[{"codigo":"000001","cst":"000","cstDescricao":"Tributação integral","descricao":"Primeira","tipoAliquota":"Padrão","nomenclatura":"NBS ou NCM","tratamento":"t","reducaoCbs":0,"reducaoIbsUf":0,"reducaoIbsMun":0,"documentos":["NFS-e"],"atualizadaEm":"2026-10-01","fundamentacao":[],"todasNbs":false},
                 {"codigo":"011001","cst":"011","cstDescricao":"Reduzida","descricao":"Primeira B","tipoAliquota":"Padrão","nomenclatura":"NBS","tratamento":"t","reducaoCbs":60,"reducaoIbsUf":60,"reducaoIbsMun":60,"documentos":[],"atualizadaEm":null,"fundamentacao":[],"todasNbs":false}]'),
  ('classes2', '[{"codigo":"400001","cst":"400","cstDescricao":"Isenção","descricao":"Segunda","tipoAliquota":"Padrão","nomenclatura":"NCM","tratamento":"t","reducaoCbs":100,"reducaoIbsUf":100,"reducaoIbsMun":100,"documentos":[],"atualizadaEm":"2026-10-01","fundamentacao":[],"todasNbs":false}]'),
  ('ncms', '[{"ncm":"22030000","descricao":"Bebidas"}]'),
  ('nbs', '[{"nbs":"101011100","descricao":"Construção A"},{"nbs":"101011200","descricao":"Construção B"}]'),
  ('vinculos1', '[{"classificacao":"011001","nbs":"101011100"}]');

/* ---------- Quem executa ---------- */
set local role anon;
select throws_ok($$select public.trocar_tabelas_do_motor('{}', '[]', '[]', '[]', '[]')$$, '42501', null, 'anon não executa a troca');
reset role;
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000086","role":"authenticated"}';
set local role authenticated;
select throws_ok($$select public.trocar_tabelas_do_motor('{}', '[]', '[]', '[]', '[]')$$, '42501', null, 'authenticated não executa a troca');
reset role;

/* ---------- Primeira cópia ---------- */
set local role service_role;
select is(public.trocar_tabelas_do_motor(
  (select valor from amostra where nome = 'v1'), (select valor from amostra where nome = 'classes1'),
  (select valor from amostra where nome = 'ncms'), (select valor from amostra where nome = 'nbs'),
  (select valor from amostra where nome = 'vinculos1')), true, 'a primeira cópia troca');
select is((select count(*)::int from public.classificacao_tributaria), 2, 'duas classificações');
select is((select count(*)::int from public.classificacao_nbs_vinculo), 1, 'um vínculo de NBS');
select is((select chave from public.classificacao_versao), 't86|V1|2026-11-09', 'a versão fica gravada');

/* ---------- Mesma versão: não duplica nem troca ---------- */
select is(public.trocar_tabelas_do_motor(
  (select valor from amostra where nome = 'v1'), (select valor from amostra where nome = 'classes2'),
  (select valor from amostra where nome = 'ncms'), (select valor from amostra where nome = 'nbs'),
  '[]'), false, 'a mesma versão não troca');
select is((select count(*)::int from public.classificacao_tributaria), 2, 'e não duplica nem muda o conteúdo');
select is((select count(*)::int from public.classificacao_tributaria where codigo = '400001'), 0, 'a classificação da segunda leitura não entrou');

/* ---------- Tabela vazia é recusada e nada muda ---------- */
select throws_ok($$select public.trocar_tabelas_do_motor(
  (select valor from amostra where nome = 'v2'), '[]', '[{"ncm":"22030000","descricao":"x"}]', '[{"nbs":"101011100","descricao":"x"}]', '[]')$$,
  '22023', 'tabelas do motor vazias: nada foi trocado', 'classificações vazias são recusadas');
select throws_ok($$select public.trocar_tabelas_do_motor(
  (select valor from amostra where nome = 'v2'), (select valor from amostra where nome = 'classes2'), '[]', '[{"nbs":"101011100","descricao":"x"}]', '[]')$$,
  '22023', 'tabelas do motor vazias: nada foi trocado', 'NCM vazio é recusado');
select throws_ok($$select public.trocar_tabelas_do_motor(
  (select valor from amostra where nome = 'v2'), (select valor from amostra where nome = 'classes2'), '[{"ncm":"22030000","descricao":"x"}]', 'null', '[]')$$,
  '22023', 'tabelas do motor vazias: nada foi trocado', 'NBS que não é lista é recusada');
select is((select chave from public.classificacao_versao), 't86|V1|2026-11-09', 'a versão antiga continua');
select is((select count(*)::int from public.classificacao_ncm), 1, 'e o NCM antigo também');

/* ---------- Linha ruim no meio da troca: desfaz tudo ---------- */
select throws_ok($$select public.trocar_tabelas_do_motor(
  (select valor from amostra where nome = 'v2'),
  '[{"codigo":"400001","cst":"400","cstDescricao":"Isenção","descricao":"Segunda","tipoAliquota":"","nomenclatura":"NCM","tratamento":"","reducaoCbs":0,"reducaoIbsUf":0,"reducaoIbsMun":0,"documentos":[],"atualizadaEm":null,"fundamentacao":[],"todasNbs":false},
   {"codigo":"ruim","cst":"400","cstDescricao":"","descricao":"x","tipoAliquota":"","nomenclatura":"","tratamento":"","reducaoCbs":0,"reducaoIbsUf":0,"reducaoIbsMun":0,"documentos":[],"atualizadaEm":null,"fundamentacao":[],"todasNbs":false}]',
  (select valor from amostra where nome = 'ncms'), (select valor from amostra where nome = 'nbs'), '[]')$$,
  '23514', null, 'código fora do padrão derruba a troca');
select is((select count(*)::int from public.classificacao_tributaria where descricao like 'Primeira%'), 2, 'a troca que falhou deixou as tabelas como estavam');
select is((select chave from public.classificacao_versao), 't86|V1|2026-11-09', 'e a versão também');

/* ---------- Versão nova: troca inteira ---------- */
select is(public.trocar_tabelas_do_motor(
  (select valor from amostra where nome = 'v2'), (select valor from amostra where nome = 'classes2'),
  (select valor from amostra where nome = 'ncms'), (select valor from amostra where nome = 'nbs'), '[]'), true, 'versão nova troca');
select is((select array_agg(codigo order by codigo) from public.classificacao_tributaria), array['400001'], 'só a classificação nova ficou');
select is((select count(*)::int from public.classificacao_nbs_vinculo), 0, 'o vínculo antigo saiu junto');
select is((select chave from public.classificacao_versao), 't86|V2|2026-12-01', 'a versão nova ficou gravada');
select is((select count(*)::int from public.classificacao_versao), 1, 'e só existe uma linha de versão');
reset role;

select * from finish();
rollback;
