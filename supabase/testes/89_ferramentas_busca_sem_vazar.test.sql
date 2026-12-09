-- Spec 009 · A busca devolve só o que a página mostra, e com a tabela ainda vazia responde sem quebrar.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- Antes da primeira cópia: nada de erro, só listas vazias e versão nula.
delete from public.classificacao_nbs_vinculo where true;
delete from public.classificacao_tributaria where true;
delete from public.classificacao_ncm where true;
delete from public.classificacao_nbs where true;
delete from public.classificacao_versao where true;

set local role anon;
select is(public.buscar_classificacoes(digitos => '000001'),
  '{"versao": null, "classificacoes": [], "ncms": [], "nbs": [], "cortou": false}'::jsonb,
  'sem tabela copiada a busca responde vazia, sem quebrar');
reset role;

set local role service_role;
select public.trocar_tabelas_do_motor(
  '{"chave":"t89|V1|2026-11-09","versaoApp":"t89","versaoDb":"V1","dataVersaoDb":"2026-11-09","descricaoVersaoDb":"Texto interno da versão","dataReferencia":"2026-12-03"}',
  (select jsonb_agg(jsonb_build_object('codigo', lpad(g::text, 6, '0'), 'cst', '000', 'cstDescricao', 'Integral', 'descricao', 'Item de teste ' || g,
    'tipoAliquota', 'Padrão', 'nomenclatura', 'NCM', 'tratamento', 't', 'reducaoCbs', 0, 'reducaoIbsUf', 0, 'reducaoIbsMun', 0,
    'documentos', '[]'::jsonb, 'atualizadaEm', null, 'fundamentacao', '[]'::jsonb, 'todasNbs', false)) from generate_series(1, 60) g),
  (select jsonb_agg(jsonb_build_object('ncm', lpad(g::text, 8, '0'), 'descricao', 'Mercadoria de teste ' || g)) from generate_series(1, 30) g),
  '[{"nbs":"101011100","descricao":"Serviço de teste"}]',
  '[]'
);
reset role;

set local role anon;
select is(jsonb_array_length(public.buscar_classificacoes(palavras => array['teste']) -> 'classificacoes'), 50, 'no máximo 50 classificações');
select is((public.buscar_classificacoes(palavras => array['teste']) ->> 'cortou')::boolean, true, 'e avisa que cortou');
select is(jsonb_array_length(public.buscar_classificacoes(palavras => array['teste']) -> 'ncms'), 20, 'no máximo 20 NCM');
select is((public.buscar_classificacoes(digitos => '000060') ->> 'cortou')::boolean, false, 'busca que cabe não corta');
select is((select array_agg(k order by k) from jsonb_object_keys(public.buscar_classificacoes(digitos => '000001') -> 'classificacoes' -> 0) k),
  array['atualizadaEm', 'codigo', 'cst', 'cstDescricao', 'descricao', 'documentos', 'fundamentacao', 'nomenclatura', 'reducaoCbs', 'reducaoIbsMun', 'reducaoIbsUf', 'tipoAliquota', 'todasNbs', 'tratamento'],
  'a classificação devolve só as colunas da página, sem a coluna de busca');
select is((select array_agg(k order by k) from jsonb_object_keys(public.buscar_classificacoes(digitos => '000001') -> 'versao') k),
  array['copiadaEm', 'dataReferencia', 'dataVersaoDb', 'versaoApp', 'versaoDb'], 'a versão não leva a descrição interna nem a chave');
reset role;

select * from finish();
rollback;
