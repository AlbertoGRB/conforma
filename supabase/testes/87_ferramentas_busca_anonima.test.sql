-- Spec 009 · A busca pública: anon só lê pela função, que recusa pedido torto e limita o que devolve.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

set local role service_role;
select public.trocar_tabelas_do_motor(
  '{"chave":"t87|V1|2026-11-09","versaoApp":"t87","versaoDb":"V1","dataVersaoDb":"2026-11-09","descricaoVersaoDb":"Teste","dataReferencia":"2026-12-03"}',
  '[{"codigo":"000001","cst":"000","cstDescricao":"Tributação integral","descricao":"Situações tributadas integralmente pelo IBS e CBS.","tipoAliquota":"Padrão","nomenclatura":"NBS ou NCM","tratamento":"Tributação integral","reducaoCbs":0,"reducaoIbsUf":0,"reducaoIbsMun":0,"documentos":["NF-e","NFS-e"],"atualizadaEm":"2026-10-01","fundamentacao":[{"texto":"Regra Geral","textoCurto":"LC 214/2025","referencia":"Livro I"}],"todasNbs":true},
    {"codigo":"011001","cst":"011","cstDescricao":"Alíquotas uniformes reduzidas","descricao":"Planos de assistência funerária.","tipoAliquota":"Uniforme nacional (referência)","nomenclatura":"NBS","tratamento":"Redução de 60%","reducaoCbs":60,"reducaoIbsUf":60,"reducaoIbsMun":60,"documentos":["NFS-e"],"atualizadaEm":"2026-10-01","fundamentacao":[],"todasNbs":false},
    {"codigo":"200001","cst":"200","cstDescricao":"Alíquota reduzida","descricao":"Serviços de transporte de bens exportados","tipoAliquota":"Padrão","nomenclatura":"NBS ou NCM","tratamento":"Alíquota zero","reducaoCbs":100,"reducaoIbsUf":100,"reducaoIbsMun":100,"documentos":[],"atualizadaEm":null,"fundamentacao":[],"todasNbs":false}]',
  '[{"ncm":"22030000","descricao":"Bebidas não alcoólicas"},{"ncm":"22030010","descricao":"Cerveja"},{"ncm":"01012100","descricao":"Reprodutores de raça pura"}]',
  '[{"nbs":"101011100","descricao":"Construção de edificações residenciais"},{"nbs":"101011200","descricao":"Serviços de manutenção"}]',
  '[{"classificacao":"011001","nbs":"101011100"}]'
);
reset role;

set local role anon;

select is((public.buscar_classificacoes(digitos => '000001') -> 'classificacoes' -> 0 ->> 'codigo'), '000001', 'o cClassTrib completo acha a classificação');
select is(jsonb_array_length(public.buscar_classificacoes(digitos => '000001') -> 'classificacoes'), 1, 'e só ela');
select is((public.buscar_classificacoes(digitos => '011') -> 'classificacoes' -> 0 ->> 'codigo'), '011001', 'o CST acha as classificações dele');
select is((public.buscar_classificacoes(digitos => '000001') -> 'classificacoes' -> 0 -> 'documentos'), '["NF-e", "NFS-e"]'::jsonb, 'devolve os documentos em que vale');
select is((public.buscar_classificacoes(digitos => '000001') -> 'classificacoes' -> 0 -> 'fundamentacao' -> 0 ->> 'textoCurto'), 'LC 214/2025', 'e a fundamentação legal');
select is((public.buscar_classificacoes(digitos => '000001') -> 'versao' ->> 'versaoDb'), 'V1', 'e a versão do motor de onde vieram');

select is((public.buscar_classificacoes(palavras => array['servicos', 'transporte']) -> 'classificacoes' -> 0 ->> 'codigo'), '200001', 'a palavra acha pela descrição, sem acento');
select is((public.buscar_classificacoes(palavras => array['SERVIÇOS']) -> 'classificacoes' -> 0 ->> 'codigo'), '200001', 'e com acento e caixa alta também');
select is(jsonb_array_length(public.buscar_classificacoes(palavras => array['palavra', 'que', 'nao', 'existe']) -> 'classificacoes'), 0, 'palavra que não existe devolve lista vazia');

select is(jsonb_array_length(public.buscar_classificacoes(digitos => '2203') -> 'ncms'), 2, 'o NCM por prefixo acha os dois');
select is((public.buscar_classificacoes(digitos => '22030010') -> 'ncms' -> 0 ->> 'descricao'), 'Cerveja', 'e o NCM completo acha um só');
select is((public.buscar_classificacoes(palavras => array['cerveja']) -> 'ncms' -> 0 ->> 'ncm'), '22030010', 'o NCM por palavra');

select is(
  (select array_agg(c ->> 'codigo' order by c ->> 'codigo') from jsonb_array_elements(public.buscar_classificacoes(digitos => '101011100') -> 'classificacoes') c),
  array['000001', '011001'], 'a NBS completa acha as classificações vinculadas e as que valem para todas');
select is(
  (select array_agg(c ->> 'codigo' order by c ->> 'codigo') from jsonb_array_elements(public.buscar_classificacoes(digitos => '101011200') -> 'classificacoes') c),
  array['000001'], 'a NBS sem vínculo só acha as que valem para todas');
select is(jsonb_array_length(public.buscar_classificacoes(digitos => '1010112') -> 'nbs'), 1, 'a NBS por prefixo mostra a NBS');
select is(jsonb_array_length(public.buscar_classificacoes(digitos => '1010112') -> 'classificacoes'), 0, 'mas sem prefixo completo não adivinha classificação');

select throws_ok($$select public.buscar_classificacoes()$$, '22023', 'informe digitos ou palavras', 'sem busca nenhuma é recusado');
select throws_ok($$select public.buscar_classificacoes(digitos => '12', palavras => array['a'])$$, '22023', 'informe digitos ou palavras', 'os dois ao mesmo tempo também');
select throws_ok($$select public.buscar_classificacoes(digitos => '1')$$, '22023', 'digitos inválidos', 'um dígito só é recusado');
select throws_ok($$select public.buscar_classificacoes(digitos => '12ab')$$, '22023', 'digitos inválidos', 'letra no código é recusada');
select throws_ok($$select public.buscar_classificacoes(palavras => array[]::text[])$$, '22023', 'palavras inválidas', 'lista de palavras vazia é recusada');
select throws_ok($$select public.buscar_classificacoes(palavras => array['   '])$$, '22023', 'palavras inválidas', 'palavra em branco é recusada');
select throws_ok($$select public.buscar_classificacoes(palavras => array['a','b','c','d','e','f','g','h','i','j','k'])$$, '22023', 'palavras inválidas', 'mais de 10 palavras é recusado');

select throws_ok(format($$select public.buscar_classificacoes(palavras => array[%L])$$, repeat('x', 41)), '22023', 'palavras inválidas', 'palavra com mais de 40 caracteres é recusada');
select lives_ok(format($$select public.buscar_classificacoes(palavras => array[%L])$$, repeat('x', 40)), 'palavra de 40 caracteres passa');
select throws_ok(format($$select public.buscar_classificacoes(palavras => array[%L, %L, %L])$$, repeat('a', 30), repeat('b', 30), repeat('c', 30)), '22023', 'palavras inválidas', 'entrada total acima de 80 caracteres é recusada');
select lives_ok(format($$select public.buscar_classificacoes(palavras => array[%L, %L, %L])$$, repeat('a', 26), repeat('b', 26), repeat('c', 26)), 'entrada de 80 caracteres passa');
select throws_ok(format($$select public.buscar_classificacoes(digitos => %L)$$, repeat('1', 21)), '22023', 'digitos inválidos', '21 dígitos são recusados');

reset role;

-- a função corta a própria consulta lenta, mesmo chamada direto por anon
select ok(
  (select 'statement_timeout=2s' = any (p.proconfig) from pg_proc p where p.oid = 'public.buscar_classificacoes(text, text[])'::regprocedure),
  'buscar_classificacoes carrega statement_timeout de 2s na definição');

select * from finish();
rollback;
