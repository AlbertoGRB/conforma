-- Relatório (007): bucket privado e trilha sem texto nem valor.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- O Supabase local é dividido com o e2e e com quem está testando, e as contagens daqui olham o banco
-- inteiro: a prova começa sem os escritórios que já estão lá. A transação desfaz tudo no fim.
truncate public.escritorio cascade;

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000078', 'authenticated', 'authenticated', 'dono-a78@teste.local', now(), '{"nome":"Dono A"}'),
  ('00000000-0000-0000-0000-000000000000', 'a2000000-0000-4000-8000-000000000078', 'authenticated', 'authenticated', 'analista-a78@teste.local', now(), '{"nome":"Analista A"}'),
  ('00000000-0000-0000-0000-000000000000', 'a3000000-0000-4000-8000-000000000078', 'authenticated', 'authenticated', 'leitura-a78@teste.local', now(), '{"nome":"Leitura A"}'),
  ('00000000-0000-0000-0000-000000000000', 'b1000000-0000-4000-8000-000000000078', 'authenticated', 'authenticated', 'dono-b78@teste.local', now(), '{"nome":"Dono B"}');
insert into public.escritorio (id, cnpj, nome) values
  ('ea000000-0000-4000-8000-000000000078', '91000001000191', 'Escritorio A'),
  ('eb000000-0000-4000-8000-000000000078', '91000002000136', 'Escritorio B');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000078', 'a1000000-0000-4000-8000-000000000078', 'dono', 'Dono A'),
  ('ea000000-0000-4000-8000-000000000078', 'a2000000-0000-4000-8000-000000000078', 'analista', 'Analista A'),
  ('ea000000-0000-4000-8000-000000000078', 'a3000000-0000-4000-8000-000000000078', 'leitura', 'Leitura A'),
  ('eb000000-0000-4000-8000-000000000078', 'b1000000-0000-4000-8000-000000000078', 'dono', 'Dono B');
insert into public.cliente (id, escritorio_id, cnpj, razao_social, origem) values
  ('ca000000-0000-4000-8000-000000000078', 'ea000000-0000-4000-8000-000000000078', '91000003000180', 'Cliente A', 'manual'),
  ('cb000000-0000-4000-8000-000000000078', 'eb000000-0000-4000-8000-000000000078', '91000004000125', 'Cliente B', 'manual');
insert into public.relatorio (id, escritorio_id, cliente_id, competencia, linguagem, secoes, dados, versao_regras, versao_modelo, criado_por) values
  ('11000000-0000-4000-8000-000000000078', 'ea000000-0000-4000-8000-000000000078', 'ca000000-0000-4000-8000-000000000078', '2026-11-01', 'dono', array['resumo'], '{"x":1}', '1.0.0', 1, 'a1000000-0000-4000-8000-000000000078'),
  ('12000000-0000-4000-8000-000000000078', 'eb000000-0000-4000-8000-000000000078', 'cb000000-0000-4000-8000-000000000078', '2026-11-01', 'dono', array['resumo'], '{"x":2}', '1.0.0', 1, 'b1000000-0000-4000-8000-000000000078');

select is((select public from storage.buckets where id = 'relatorios'), false, 'bucket relatorios é privado');
select is((select file_size_limit from storage.buckets where id = 'relatorios'), 5242880::bigint, 'bucket limita em 5 MB');
select is((select count(*)::int from pg_policies where schemaname = 'storage' and tablename = 'objects'
  and (coalesce(qual, '') like '%relatorios%' or coalesce(with_check, '') like '%relatorios%')), 0, 'nenhuma política do bucket para authenticated');

update public.relatorio set situacao = 'pronto', arquivo_caminho = 'ea/ca/11.pdf', gerado_em = now(), tamanho_bytes = 10, paginas = 1
  where id = '11000000-0000-4000-8000-000000000078';

set local request.jwt.claims = '{"sub":"a2000000-0000-4000-8000-000000000078","role":"authenticated"}';
set local role authenticated;
select is(public.caminho_do_relatorio('11000000-0000-4000-8000-000000000078'), 'ea/ca/11.pdf', 'analista recebe o caminho do PDF pronto');
select is(public.caminho_do_relatorio('12000000-0000-4000-8000-000000000078'), null, 'não vê o do B');
select throws_ok($$select public.apagar_relatorio('11000000-0000-4000-8000-000000000078')$$, '42501', null, 'analista não apaga relatório gerado');
reset role;
select is((select count(*)::int from public.evento_auditoria where acao = 'relatorio.baixado' and alvo_id = '11000000-0000-4000-8000-000000000078'), 1, 'cada download deixa uma linha na trilha');
select is((select detalhes from public.evento_auditoria where acao = 'relatorio.baixado' and alvo_id = '11000000-0000-4000-8000-000000000078'), '{}'::jsonb, 'a trilha do download não leva texto nem valor');

set local request.jwt.claims = '{"sub":"a3000000-0000-4000-8000-000000000078","role":"authenticated"}';
set local role authenticated;
select is(public.caminho_do_relatorio('11000000-0000-4000-8000-000000000078'), null, 'leitura não baixa');
reset role;
select is((select count(*)::int from public.evento_auditoria where acao = 'relatorio.baixado'), 1, 'leitura não deixa trilha');

-- Rascunho não baixa; criar e apagar deixam trilha sem texto
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000078","role":"authenticated"}';
set local role authenticated;
select lives_ok($$select * from public.criar_rascunho_do_relatorio('ca000000-0000-4000-8000-000000000078', '2026-05-01', 'dono', array['resumo'], '{"versaoDoModelo":1}', 'Texto secreto do recado', 'ia', '1.0.0')$$, 'cria rascunho');
select throws_ok($$select public.caminho_do_relatorio((select id from public.relatorio where competencia = '2026-05-01'))$$, 'P0001', 'situacao_invalida', 'rascunho não baixa');
select is(public.apagar_relatorio((select id from public.relatorio where competencia = '2026-05-01')), '', 'dono apaga rascunho sem arquivo');
select is(public.apagar_relatorio('11000000-0000-4000-8000-000000000078'), 'ea/ca/11.pdf', 'dono apaga o gerado e recebe o caminho');
reset role;
select is((select count(*)::int from public.evento_auditoria where acao in ('relatorio.criado', 'relatorio.apagado') and detalhes::text like '%secreto%'), 0, 'a trilha não leva o texto do recado');
select is((select count(*)::int from public.evento_auditoria where acao = 'relatorio.apagado'), 2, 'trilha relatorio.apagado');
select is((select count(*)::int from public.relatorio where id = '11000000-0000-4000-8000-000000000078' and apagado_em is not null and dados = '{}'::jsonb), 1, 'o gerado fica só como linha de controle');

select * from finish();
rollback;
