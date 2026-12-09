-- Critério 3 do MVP: toda análise grava a versão do motor e da base; trocar a versão não altera a antiga.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

truncate public.escritorio cascade;

insert into public.escritorio (id, cnpj, nome) values
  ('ea000000-0000-4000-8000-000000000099', '91000001000191', 'Escritorio A');
insert into public.cliente (id, escritorio_id, cnpj, razao_social, origem) values
  ('ca000000-0000-4000-8000-000000000099', 'ea000000-0000-4000-8000-000000000099', '91000003000180', 'Cliente A', 'manual');
insert into public.nota (id, escritorio_id, cliente_id, chave, modelo, numero, serie, emitida_em, competencia,
  situacao, assinatura, valor_total, caminho_xml, lida, versao_leitor) values
  ('2a000000-0000-4000-8000-000000000099', 'ea000000-0000-4000-8000-000000000099', 'ca000000-0000-4000-8000-000000000099',
   '35261191000003000180550010000000991000000011', 'nfe', '991', '1', '2026-11-05T10:00:00-03:00', '2026-11-01', 'lida', 'valida', 100.00, 'a.xml', '{}', '2.0.0');

-- A mesma entrada (mesmo hash), analisada por duas versões do motor e da base.
create function pg_temp.analise(p_chave text, p_app text, p_resultado text, p_pendencias jsonb)
returns jsonb language sql as $$
  select jsonb_build_object(
    'resultado', p_resultado, 'simulado', false, 'versaoRegras', '1.0.0',
    'versaoMotor', jsonb_build_object('regimeRegular', jsonb_build_object('versaoApp', p_app)),
    'versaoMotorChave', p_chave,
    'versaoLeitor', '2.0.0', 'entradaHash', repeat('a', 64), 'conferencias', '{"leiaute": "ok"}'::jsonb,
    'itens', '[]'::jsonb, 'naoApurado', '[]'::jsonb, 'duracaoMs', 12, 'pendencias', p_pendencias,
    'conferidos', '["cbs_diferente"]'::jsonb);
$$;

select public.gravar_analise('ea000000-0000-4000-8000-000000000099', '2a000000-0000-4000-8000-000000000099',
  pg_temp.analise('rr=1.7.2/V0073/2026-11-09;sn=-', '1.7.2', 'com_pendencia', jsonb_build_array(jsonb_build_object(
    'codigo', 'cbs_diferente', 'severidade', 'corrigir', 'item', 1, 'campo', 'vCBS', 'declarado', '10.00', 'motor', '9.00',
    'unidade', 'reais', 'impactoCentavos', '100', 'dados', '{"aliquotaDeclarada": "1.00"}'::jsonb,
    'chaveDaCausa', '1.00>0.90/000001'))));

create temporary table antiga on commit drop as
  select id, resultado, versao_motor, versao_motor_chave, itens, conferencias, criada_em from public.analise;

select is((select (public.gravar_analise('ea000000-0000-4000-8000-000000000099', '2a000000-0000-4000-8000-000000000099',
  pg_temp.analise('rr=1.7.3/V0074/2026-12-01;sn=-', '1.7.3', 'conforme', '[]'::jsonb)))->>'criada'), 'true',
  'a mesma nota com outra versão do motor e da base gera análise nova');
select is((select count(*)::int from public.analise), 2, 'as duas análises ficam lado a lado');

select is((select a.resultado::text from public.analise a join antiga o using (id)), 'com_pendencia', 'a antiga mantém o resultado');
select is((select a.versao_motor_chave from public.analise a join antiga o using (id)), 'rr=1.7.2/V0073/2026-11-09;sn=-', 'a antiga mantém a versão do motor e da base');
select is((select a.versao_motor from public.analise a join antiga o using (id)), (select versao_motor from antiga), 'a antiga mantém o detalhe da versão');
select is((select count(*)::int from public.pendencia p join antiga o on o.id = p.analise_id), 1, 'a pendência da antiga continua ligada a ela');

select is((select a.versao_motor_chave from public.analise_atual t join public.analise a on a.id = t.analise_id),
  'rr=1.7.3/V0074/2026-12-01;sn=-', 'a análise atual da nota é a da versão nova');

select is((select count(*)::int from public.analise a join antiga o using (id)
  where a.itens = o.itens and a.conferencias = o.conferencias and a.criada_em = o.criada_em), 1, 'nada mais mudou na antiga');

select * from finish();
rollback;
