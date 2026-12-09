-- Análise (004): as versões do motor das análises vigentes de um cliente, sem repetir e isoladas por escritório.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000081', 'authenticated', 'authenticated', 'dono81@teste.local', now(), '{"nome":"Dono"}'),
  ('00000000-0000-0000-0000-000000000000', 'a4000000-0000-4000-8000-000000000081', 'authenticated', 'authenticated', 'fora81@teste.local', now(), '{"nome":"Fora"}');
insert into public.escritorio (id, cnpj, nome) values
  ('ea000000-0000-4000-8000-000000000081', '91000081000185', 'Escritorio A'),
  ('eb000000-0000-4000-8000-000000000081', '91000082000120', 'Escritorio B');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000081', 'a1000000-0000-4000-8000-000000000081', 'dono', 'Dono'),
  ('eb000000-0000-4000-8000-000000000081', 'a4000000-0000-4000-8000-000000000081', 'dono', 'Fora');
insert into public.cliente (id, escritorio_id, cnpj, razao_social, origem) values
  ('ca000000-0000-4000-8000-000000000081', 'ea000000-0000-4000-8000-000000000081', '91000083000174', 'Cliente A', 'manual');

insert into public.nota (id, escritorio_id, cliente_id, chave, modelo, numero, serie, emitida_em, competencia,
  situacao, assinatura, valor_total, caminho_xml, lida, versao_leitor)
select ('2a00000' || n || '-0000-4000-8000-000000000081')::uuid, 'ea000000-0000-4000-8000-000000000081', 'ca000000-0000-4000-8000-000000000081',
  '3526119100008100018055001000000' || lpad(n::text, 4, '0') || '1000000001', 'nfe', n::text, '1',
  ('2026-1' || case when n = 4 then '0' else '1' end || '-0' || n || 'T10:00:00-03:00')::timestamptz,
  case when n = 4 then '2026-10-01' else '2026-11-01' end::date, 'lida', 'valida', 100.00, 'a.xml',
  '{"totais": {"vIBS": "1.00", "vCBS": "9.00"}}', '2.0.0'
from generate_series(1, 4) n;

create function pg_temp.grava(p_n integer, p_app text, p_simples boolean)
returns jsonb language sql as $$
  select public.gravar_analise('ea000000-0000-4000-8000-000000000081', ('2a00000' || p_n || '-0000-4000-8000-000000000081')::uuid, jsonb_build_object(
    'resultado', 'conforme', 'simulado', false, 'versaoRegras', '1.0.0',
    'versaoMotor', jsonb_build_object(
      'regimeRegular', jsonb_build_object('motor', 'regime-regular', 'versaoApp', p_app, 'versaoDb', 'V0073', 'dataVersaoDb', '2026-11-09'),
      'simplesNacional', case when p_simples then jsonb_build_object('motor', 'simples-nacional', 'versaoApp', '1.0.4', 'versaoDb', 'V0049', 'dataVersaoDb', '2026-10-30') else null end),
    'versaoMotorChave', 'rr=' || p_app || ';sn=' || p_simples::text, 'versaoLeitor', '2.0.0', 'entradaHash', repeat(p_n::text, 64),
    'conferencias', '{}'::jsonb, 'itens', '[]'::jsonb, 'conferidos', '[]'::jsonb, 'naoApurado', '[]'::jsonb, 'pendencias', '[]'::jsonb));
$$;

select pg_temp.grava(1, '1.7.2', false);
select pg_temp.grava(2, '1.7.2', false);
select pg_temp.grava(3, '1.7.2', true);
select pg_temp.grava(4, '1.7.1', false);

select has_function('public', 'versoes_do_motor', array['uuid', 'date'], 'a função de leitura existe');
select ok(obj_description('public.versoes_do_motor(uuid, date)'::regprocedure, 'pg_proc') like 'rpc:%', 'o comentário começa com rpc:');
select ok(not has_function_privilege('anon', 'public.versoes_do_motor(uuid, date)', 'execute'), 'anon não executa');
select ok(not has_function_privilege('authenticated', 'privado.versoes_do_motor(uuid, date)', 'execute'), 'a função privada fica fechada');

set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000081","role":"authenticated"}';
set local role authenticated;
select is(jsonb_array_length(public.versoes_do_motor('ca000000-0000-4000-8000-000000000081', '2026-11-01')), 2,
  'novembro: o regime regular uma vez e o Simples uma vez, sem repetir');
select ok(public.versoes_do_motor('ca000000-0000-4000-8000-000000000081', '2026-11-01') @> '[{"motor": "simples-nacional", "versaoApp": "1.0.4"}]',
  'o Simples entra quando alguma análise o usou');
select ok(not (public.versoes_do_motor('ca000000-0000-4000-8000-000000000081', '2026-11-01') @> '[{"versaoApp": "1.7.1"}]'),
  'outra competência fica de fora');
select is(jsonb_array_length(public.versoes_do_motor('ca000000-0000-4000-8000-000000000081', null)), 3,
  'sem competência: todas as versões vigentes do cliente');

set local request.jwt.claims = '{"sub":"a4000000-0000-4000-8000-000000000081","role":"authenticated"}';
select is(public.versoes_do_motor('ca000000-0000-4000-8000-000000000081', '2026-11-01'), '[]'::jsonb,
  'outro escritório não vê as versões');

select * from finish();
rollback;
