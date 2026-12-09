-- Análise (004), métricas: as definições da spec, a conformidade fixa, e o isolamento das leituras.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000067', 'authenticated', 'authenticated', 'dono67@teste.local', now(), '{"nome":"Dono"}'),
  ('00000000-0000-0000-0000-000000000000', 'a3000000-0000-4000-8000-000000000067', 'authenticated', 'authenticated', 'leitura67@teste.local', now(), '{"nome":"Leitura"}'),
  ('00000000-0000-0000-0000-000000000000', 'a4000000-0000-4000-8000-000000000067', 'authenticated', 'authenticated', 'fora67@teste.local', now(), '{"nome":"Fora"}');
insert into public.escritorio (id, cnpj, nome) values
  ('ea000000-0000-4000-8000-000000000067', '91000001000191', 'Escritorio A'),
  ('eb000000-0000-4000-8000-000000000067', '91000002000136', 'Escritorio B');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000067', 'a1000000-0000-4000-8000-000000000067', 'dono', 'Dono'),
  ('ea000000-0000-4000-8000-000000000067', 'a3000000-0000-4000-8000-000000000067', 'leitura', 'Leitura'),
  ('eb000000-0000-4000-8000-000000000067', 'a4000000-0000-4000-8000-000000000067', 'dono', 'Fora');
insert into public.cliente (id, escritorio_id, cnpj, razao_social, origem) values
  ('ca000000-0000-4000-8000-000000000067', 'ea000000-0000-4000-8000-000000000067', '91000003000180', 'Cliente A', 'manual');

insert into public.nota (id, escritorio_id, cliente_id, chave, modelo, numero, serie, emitida_em, competencia,
  situacao, assinatura, valor_total, caminho_xml, lida, versao_leitor)
select ('2a00000' || n || '-0000-4000-8000-000000000067')::uuid, 'ea000000-0000-4000-8000-000000000067', 'ca000000-0000-4000-8000-000000000067',
  '3526119100000300018055001000000' || lpad(n::text, 4, '0') || '1000000001', 'nfe', n::text, '1',
  ('2026-11-0' || n || 'T10:00:00-03:00')::timestamptz, '2026-11-01', 'lida', 'valida', 100.00, 'a.xml',
  '{"totais": {"vIBS": "1.00", "vCBS": "9.00"}}', '2.0.0'
from generate_series(1, 7) n;

create function pg_temp.grava(p_n integer, p_resultado text, p_pendencia boolean, p_impacto text default '200', p_chave text default 'k')
returns jsonb language sql as $$
  select public.gravar_analise('ea000000-0000-4000-8000-000000000067', ('2a00000' || p_n || '-0000-4000-8000-000000000067')::uuid, jsonb_build_object(
    'resultado', p_resultado, 'simulado', false, 'versaoRegras', '1.0.0', 'versaoMotor', '{}'::jsonb,
    'versaoMotorChave', 'k', 'versaoLeitor', '2.0.0', 'entradaHash', repeat(p_n::text, 64), 'conferencias', '{}'::jsonb,
    'itens', '[]'::jsonb, 'conferidos', '[]'::jsonb, 'naoApurado', case when p_resultado = 'nao_apurado' then '[{"item": null, "motivo": "mei_fora_do_escopo"}]'::jsonb else '[]'::jsonb end,
    'pendencias', case when p_pendencia then jsonb_build_array(jsonb_build_object(
      'codigo', 'cbs_diferente', 'severidade', 'corrigir', 'item', 1, 'campo', 'vCBS', 'impactoCentavos', p_impacto,
      'impacto2027Centavos', '30', 'dados', '{}'::jsonb, 'chaveDaCausa', p_chave)) else '[]'::jsonb end));
$$;

select pg_temp.grava(1, 'conforme', false);
select pg_temp.grava(2, 'com_pendencia', true, '200', 'k2');
select pg_temp.grava(3, 'com_pendencia', true, '300', 'k3');
select pg_temp.grava(4, 'com_pendencia', true, '400', 'k4');
select pg_temp.grava(5, 'nao_apurado', false);
select pg_temp.grava(7, 'fora_da_reforma', false);

set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000067","role":"authenticated"}';
set local role authenticated;
select public.corrigir_pendencia((select p.id from public.pendencia p where p.nota_id = '2a000003-0000-4000-8000-000000000067'));
select public.ignorar_pendencia((select p.id from public.pendencia p where p.nota_id = '2a000004-0000-4000-8000-000000000067'), 'erro_do_conforma');

create temp table placar on commit drop as select * from public.placar_dos_clientes('2026-11-01', null, null);
select is((select notas_conferidas from placar), 4, 'notas conferidas: as que têm primeira conclusiva');
select is((select conformes from placar), 1, 'conformes');
select is((select com_problema from placar), 3, 'com problema');
select is((select conformes + com_problema from placar), (select notas_conferidas from placar), 'conformes mais com problema é notas conferidas');
select is((select abertas from placar), 1, 'abertas: notas com pendência aberta');
select is((select corrigidas from placar), 1, 'corrigidas');
select is((select ignoradas from placar), 1, 'ignorada sai das abertas e aparece à parte');
select is((select nao_apuradas from placar), 1, 'não apuradas à parte');
select is((select sem_analise from placar), 1, 'sem análise à parte');
select is((select fora_da_reforma from placar), 1, 'fora da reforma à parte');
select is((select valor_em_jogo_centavos from placar), 200::bigint, 'valor em jogo: só as abertas');
select is((select valor_em_jogo_2027_centavos from placar), 30::bigint, 'projeção de 2027 das abertas');
select is((select valor_conferido from placar), 40.00::numeric, 'valor conferido: CBS e IBS das quatro notas conferidas');
select is((select avaliacao_corrigidas from placar), 1, 'avaliação: corrigidas');
select is((select avaliacao_discordancia from placar), 1, 'avaliação: ignoradas por erro do Conforma');
select is((select avaliacao_abertas from placar), 1, 'avaliação: abertas');
select is((select corrigir_apontadas from placar), 3, 'severidade corrigir: notas apontadas');
select is((select corrigir_abertas from placar), 1, 'severidade corrigir: notas abertas');
select is((select causas_abertas from placar), 1, 'causas abertas');

-- Corrigir depois não melhora a conformidade; a primeira análise conclusiva é fixa
select public.corrigir_pendencia((select p.id from public.pendencia p where p.nota_id = '2a000002-0000-4000-8000-000000000067'));
select is((select conformes from public.placar_dos_clientes('2026-11-01', null, null)), 1, 'corrigir não muda a conformidade');
select is((select abertas from public.placar_dos_clientes('2026-11-01', null, null)), 0, 'mas zera as abertas');

-- Filtros
select is((select count(*)::int from public.placar_dos_clientes('2026-10-01', null, null) where notas_conferidas > 0), 0, 'outra competência não tem nota conferida');
select is((select count(*)::int from public.placar_dos_clientes(null, 'ca000000-0000-4000-8000-000000000067', null)), 1, 'filtro por cliente');
select is((select count(*)::int from public.placar_dos_clientes(null, null, 'a1000000-0000-4000-8000-000000000067')), 0, 'filtro por responsável sem cliente dele');
select is((public.listar_causas(null, 'corrigida', null, null, null, null, null, null, 'severidade', 1, 20))->>'total', '2', 'causas corrigidas listadas');
select is((public.listar_notas_analisadas(null, null, 'sem_analise', null, null, null, null, null, null, 1, 20))->>'total', '1', 'nota sem análise listada');
select is((public.listar_notas_analisadas(null, null, null, 'mei_fora_do_escopo', null, null, null, null, null, 1, 20))->>'total', '1', 'filtro por motivo de não apurado');
select is(jsonb_typeof(public.detalhe_da_analise('2a000002-0000-4000-8000-000000000067')->'analise'->'itens'), 'array', 'o detalhe traz a memória de cálculo');
select is(jsonb_array_length(public.detalhe_da_analise('2a000002-0000-4000-8000-000000000067')->'pendencias'), 1, 'e as pendências da nota');

-- Leitura lê o placar
set local request.jwt.claims = '{"sub":"a3000000-0000-4000-8000-000000000067","role":"authenticated"}';
select is((select count(*)::int from public.placar_dos_clientes(null, null, null)), 1, 'leitura lê o placar');

-- Outro escritório não vê nada
set local request.jwt.claims = '{"sub":"a4000000-0000-4000-8000-000000000067","role":"authenticated"}';
select is((select count(*)::int from public.placar_dos_clientes(null, null, null)), 0, 'o escritório B não vê o cliente do A');
select is((public.listar_causas(null, 'aberta', null, null, null, null, null, null, 'severidade', 1, 20))->>'total', '0', 'nem as causas');
select is((public.listar_notas_analisadas(null, null, null, null, null, null, null, null, null, 1, 20))->>'total', '0', 'nem as notas');
select is(public.detalhe_da_analise('2a000002-0000-4000-8000-000000000067'), null, 'nem o detalhe da nota');
select is((public.listar_nota_faltando(null, null, 'aberta', null, 1, 20))->>'total', '0', 'nem os avisos');
reset role;

select * from finish();
rollback;
