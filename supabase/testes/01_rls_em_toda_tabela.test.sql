-- Toda tabela de public tem RLS ligada e política; anon não alcança nada.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

select is(
  (select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity),
  0, 'toda tabela de public tem RLS ligada');

-- cache_cnpj e as tabelas de classificação (009) são sem política de propósito: só o service_role (ignora RLS) acessa;
-- a leitura pública das classificações passa só pela função buscar_classificacoes
select is(
  array(select c.relname::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and c.relname <> 'cache_cnpj' and c.relname not like 'classificacao\_%'
      and not exists (select 1 from pg_policy p where p.polrelid = c.oid)),
  array[]::text[], 'toda tabela de public, menos cache_cnpj e as de classificação, tem ao menos uma política');

select is(
  (select count(*)::int from pg_policy p where p.polrelid = 'public.cache_cnpj'::regclass),
  0, 'cache_cnpj não tem política (acesso só do servidor)');

select is(
  (select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('public', 'privado') and c.relkind in ('r', 'p', 'v', 'm', 'S')
      and (has_table_privilege('anon', c.oid, 'select, insert, update, delete, truncate, references, trigger')
           or has_any_column_privilege('anon', c.oid, 'select, insert, update, references'))),
  0, 'anon não tem privilégio em nenhuma tabela, view ou sequência de public e privado');

select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'privado') and has_function_privilege('anon', p.oid, 'execute')
      and p.proname <> 'buscar_classificacoes'),
  0, 'anon não executa nenhuma função de public e privado, fora a busca pública de classificações (009)');

select is(
  (select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'privado' and c.relkind in ('r', 'p', 'v', 'm')
      and has_table_privilege('authenticated', c.oid, 'select, insert, update, delete')),
  0, 'authenticated não acessa nenhuma tabela do schema privado');

select is(has_table_privilege('authenticated', 'public.cache_cnpj', 'select'), false,
  'authenticated não lê cache_cnpj');

-- Cada spec marca a função que abre para authenticated com o comentário "rpc: ..." e testa as suas.
select is(
  array(select p.proname::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and has_function_privilege('authenticated', p.oid, 'execute')
      and coalesce(obj_description(p.oid, 'pg_proc'), '') not like 'rpc: %'
    order by 1),
  array[]::text[],
  'toda função de public que authenticated executa está marcada como rpc');

select ok(
  array['aceitar_convite', 'criar_escritorio', 'equipe_do_escritorio'] <@
    array(select p.proname::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and has_function_privilege('authenticated', p.oid, 'execute')),
  'authenticated executa as funções da 001');

select ok(
  array['aceitar_convite', 'consumir_limite', 'criar_escritorio', 'equipe_do_escritorio'] <@
    array(select p.proname::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and has_function_privilege('service_role', p.oid, 'execute')),
  'service_role executa as funções públicas da 001, inclusive consumir_limite');

select is(has_function_privilege('authenticated', 'public.consumir_limite(text, integer, integer)', 'execute'),
  false, 'consumir_limite continua só do servidor');

select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'privado') and p.prosecdef
      and not (p.proconfig @> array['search_path=""'])),
  0, 'toda função security definer tem search_path vazio');

select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'privado')
      and exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where a.grantee = 0)),
  0, 'nenhuma função de public e privado concede execute a PUBLIC');

select is(
  (select count(*)::int from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'v'),
  0, 'public não tem view (se nascer, precisa de security_invoker)');

select is(
  (select c.relpersistence::text from pg_class c where c.oid = 'privado.limite_taxa'::regclass),
  'u', 'limite_taxa é UNLOGGED');

select is(
  (select count(*)::int from cron.job where jobname in ('limpar-limite-taxa', 'vencer-convites', 'limpar-cache-cnpj')),
  3, 'os três jobs do pg_cron existem');

select is(
  (select count(*)::int from cron.job where jobname in ('limpar-limite-taxa', 'vencer-convites', 'limpar-cache-cnpj') and active),
  0, 'os três jobs nascem desligados');

select is((select public from storage.buckets where id = 'marcas'), false, 'o bucket marcas é privado');

select * from finish();
rollback;
