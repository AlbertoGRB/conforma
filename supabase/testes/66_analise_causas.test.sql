-- Análise (004), causas: seis notas, uma causa; baixar e reabrir a causa; nota atrasada e nota nova.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- O Supabase local é dividido com o e2e e com quem está testando, e as rotinas daqui varrem o banco
-- inteiro: a prova começa sem os escritórios que já estão lá. A transação desfaz tudo no fim.
truncate public.escritorio cascade;

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000066', 'authenticated', 'authenticated', 'dono66@teste.local', now(), '{"nome":"Dono"}');
insert into public.escritorio (id, cnpj, nome) values ('ea000000-0000-4000-8000-000000000066', '91000001000191', 'Escritorio A');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000066', 'a1000000-0000-4000-8000-000000000066', 'dono', 'Dono');
insert into public.cliente (id, escritorio_id, cnpj, razao_social, origem) values
  ('ca000000-0000-4000-8000-000000000066', 'ea000000-0000-4000-8000-000000000066', '91000003000180', 'Cliente A', 'manual');

-- Seis notas do mesmo cliente, todas com a mesma causa (cbs_diferente, mesma chave)
insert into public.nota (id, escritorio_id, cliente_id, chave, modelo, numero, serie, emitida_em, competencia,
  situacao, assinatura, valor_total, caminho_xml, lida, versao_leitor)
select ('2a00000' || n || '-0000-4000-8000-000000000066')::uuid, 'ea000000-0000-4000-8000-000000000066', 'ca000000-0000-4000-8000-000000000066',
  '3526119100000300018055001000000' || lpad(n::text, 4, '0') || '1000000001', 'nfe', n::text, '1',
  ('2026-11-0' || n || 'T10:00:00-03:00')::timestamptz, '2026-11-01', 'lida', 'valida', 100.00, 'a.xml', '{}', '2.0.0'
from generate_series(1, 6) n;

create function pg_temp.grava(p_nota uuid, p_hash text) returns jsonb language sql as $$
  select public.gravar_analise('ea000000-0000-4000-8000-000000000066', p_nota, jsonb_build_object(
    'resultado', 'com_pendencia', 'simulado', false, 'versaoRegras', '1.0.0', 'versaoMotor', '{}'::jsonb,
    'versaoMotorChave', 'k', 'versaoLeitor', '2.0.0', 'entradaHash', repeat(p_hash, 64), 'conferencias', '{}'::jsonb,
    'itens', '[]'::jsonb, 'conferidos', '[]'::jsonb, 'pendencias', jsonb_build_array(jsonb_build_object(
      'codigo', 'cbs_diferente', 'severidade', 'corrigir', 'item', 1, 'campo', 'vCBS', 'impactoCentavos', '100',
      'dados', '{}'::jsonb, 'chaveDaCausa', '0.90>1.00/000001'))));
$$;

select pg_temp.grava(('2a00000' || n || '-0000-4000-8000-000000000066')::uuid, n::text) from generate_series(1, 6) n;

select is((select count(*)::int from public.causa), 1, 'seis notas com o mesmo erro formam uma causa só');
select is((select pendencias_total from public.causa), 6, 'a causa tem seis pendências');
select is((select notas_abertas from public.causa), 6, 'e seis notas abertas');
select is((select primeira_emissao::text from public.causa), '2026-11-01', 'primeira emissão da causa');
select is((select ultima_emissao::text from public.causa), '2026-11-06', 'última emissão da causa');

set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000066","role":"authenticated"}';
set local role authenticated;
select is(public.corrigir_causa((select id from public.causa)), 6, 'corrigir a causa baixa as seis');
select is((select count(*)::int from public.pendencia where situacao = 'corrigida'), 6, 'as seis pendências ficam corrigidas');
select is((select count(*)::int from public.analise_atual where pendencias_abertas = 0), 6, 'e as seis notas ficam sem aberta');
select is((select situacao::text from public.causa), 'corrigida', 'a causa fica corrigida');
reset role;

-- Nota atrasada: emitida até a data da baixa, nasce baixada
insert into public.nota (id, escritorio_id, cliente_id, chave, modelo, numero, serie, emitida_em, competencia,
  situacao, assinatura, valor_total, caminho_xml, lida, versao_leitor) values
  ('2b000000-0000-4000-8000-000000000066', 'ea000000-0000-4000-8000-000000000066', 'ca000000-0000-4000-8000-000000000066',
   '35261191000003000180550010000000071000000011', 'nfe', '7', '1', '2026-11-07T10:00:00-03:00', '2026-11-01', 'lida', 'valida', 100.00, 'a.xml', '{}', '2.0.0');
select pg_temp.grava('2b000000-0000-4000-8000-000000000066', '7');
select is((select situacao::text from public.pendencia where nota_id = '2b000000-0000-4000-8000-000000000066'), 'corrigida', 'a nota atrasada nasce baixada');
select is((select situacao::text from public.causa), 'corrigida', 'a causa segue corrigida');
select is((select pendencias_total from public.causa), 7, 'e passa a contar sete');

-- Nota nova: emitida depois da baixa, a causa reabre
insert into public.nota (id, escritorio_id, cliente_id, chave, modelo, numero, serie, emitida_em, competencia,
  situacao, assinatura, valor_total, caminho_xml, lida, versao_leitor) values
  ('2c000000-0000-4000-8000-000000000066', 'ea000000-0000-4000-8000-000000000066', 'ca000000-0000-4000-8000-000000000066',
   '35261191000003000180550010000000081000000011', 'nfe', '8', '1', now() + interval '1 day', '2026-11-01', 'lida', 'valida', 100.00, 'a.xml', '{}', '2.0.0');
select pg_temp.grava('2c000000-0000-4000-8000-000000000066', '8');
select is((select situacao::text from public.pendencia where nota_id = '2c000000-0000-4000-8000-000000000066'), 'aberta', 'a nota emitida depois nasce aberta');
select is((select situacao::text from public.causa), 'aberta', 'e a causa reabre');
select is((select baixada_em from public.causa), null, 'sem data de baixa');
select is((select notas_abertas from public.causa), 1, 'só a nota nova está aberta');

-- Reabrir devolve as baixadas
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000066","role":"authenticated"}';
set local role authenticated;
select is(public.reabrir_causa((select id from public.causa)), 7, 'reabrir devolve as sete baixadas');
select is((select count(*)::int from public.pendencia where situacao = 'aberta'), 8, 'as oito ficam abertas');
select is((select notas_abertas from public.causa), 8, 'a causa tem oito notas abertas');
reset role;

-- A causa é única por cliente, código, chave e simulado
select is((select count(*)::int from public.causa), 1, 'continua uma causa só');
select throws_ok($$insert into public.causa (escritorio_id, cliente_id, codigo, chave, simulado, severidade)
  values ('ea000000-0000-4000-8000-000000000066', 'ca000000-0000-4000-8000-000000000066', 'cbs_diferente', '0.90>1.00/000001', false, 'corrigir')$$,
  '23505', null, 'a mesma causa não entra duas vezes');
select throws_ok($$insert into public.causa (escritorio_id, cliente_id, codigo, chave, simulado, severidade)
  values ('ea000000-0000-4000-8000-000000000066', 'ca000000-0000-4000-8000-000000000066', 'cbs_diferente', 'valor R$ 10', false, 'corrigir')$$,
  '23514', null, 'a chave da causa recusa caractere fora da lista');

select * from finish();
rollback;
