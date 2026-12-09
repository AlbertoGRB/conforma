-- Análise (004), cancelamento e referência: gatilho, chave composta, referência só leitura e contexto do worker.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- O Supabase local é dividido com o e2e e com quem está testando, e as rotinas daqui varrem o banco
-- inteiro: a prova começa sem os escritórios que já estão lá. A transação desfaz tudo no fim.
truncate public.escritorio cascade;

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000069', 'authenticated', 'authenticated', 'dono69@teste.local', now(), '{"nome":"Dono"}');
insert into public.escritorio (id, cnpj, nome) values
  ('ea000000-0000-4000-8000-000000000069', '91000001000191', 'Escritorio A'),
  ('eb000000-0000-4000-8000-000000000069', '91000002000136', 'Escritorio B');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000069', 'a1000000-0000-4000-8000-000000000069', 'dono', 'Dono');
insert into public.cliente (id, escritorio_id, cnpj, razao_social, origem) values
  ('ca000000-0000-4000-8000-000000000069', 'ea000000-0000-4000-8000-000000000069', '91000003000180', 'Cliente A', 'manual'),
  ('cb000000-0000-4000-8000-000000000069', 'eb000000-0000-4000-8000-000000000069', '91000004000125', 'Cliente B', 'manual');
insert into public.nota (id, escritorio_id, cliente_id, chave, modelo, numero, serie, emitida_em, competencia,
  situacao, assinatura, valor_total, caminho_xml, lida, versao_leitor) values
  ('2a000000-0000-4000-8000-000000000069', 'ea000000-0000-4000-8000-000000000069', 'ca000000-0000-4000-8000-000000000069',
   '35261191000003000180550010000000691000000011', 'nfe', '691', '1', '2026-11-05T10:00:00-03:00', '2026-11-01', 'lida', 'valida', 100.00, 'a.xml',
   '{"municipioFatoGerador": "3550308"}', '2.0.0');

-- Chave composta: análise de uma nota com o escritório errado é recusada
select throws_ok($$insert into public.analise (escritorio_id, cliente_id, nota_id, resultado, versao_regras, versao_motor, versao_motor_chave,
  versao_leitor, entrada_hash, conferencias, itens)
  values ('eb000000-0000-4000-8000-000000000069', 'cb000000-0000-4000-8000-000000000069', '2a000000-0000-4000-8000-000000000069',
  'conforme', '1.0.0', '{}', 'k', '2.0.0', repeat('a', 64), '{}', '[]')$$, '23503', null, 'a análise prova que nota e escritório combinam');
select throws_ok($$insert into public.nota_faltando (escritorio_id, cliente_id, tipo) values
  ('eb000000-0000-4000-8000-000000000069', 'ca000000-0000-4000-8000-000000000069', 'cliente_sem_nota')$$, '23503', null, 'e o cliente também tem de ser do escritório');
select is((select count(*)::int from pg_constraint where conname = 'nota_escritorio_id_unico'), 1, 'a constraint nota_escritorio_id_unico existe');
select is((select count(*)::int from pg_constraint where confrelid = 'public.nota'::regclass and contype = 'f'
  and conrelid in ('public.analise'::regclass, 'public.analise_atual'::regclass, 'public.pendencia'::regclass) and array_length(conkey, 1) = 2), 3, 'as três tabelas usam a chave composta');
select is((select count(*)::int from pg_constraint where confrelid = 'public.nota'::regclass and contype = 'f'
  and conrelid in ('public.analise'::regclass, 'public.analise_atual'::regclass, 'public.pendencia'::regclass) and array_length(conkey, 1) = 1), 0, 'e nenhuma referência simples sobrou');

-- Gatilho de cancelamento
select public.gravar_analise('ea000000-0000-4000-8000-000000000069', '2a000000-0000-4000-8000-000000000069', jsonb_build_object(
  'resultado', 'com_pendencia', 'simulado', false, 'versaoRegras', '1.0.0', 'versaoMotor', '{}'::jsonb,
  'versaoMotorChave', 'k', 'versaoLeitor', '2.0.0', 'entradaHash', repeat('a', 64), 'conferencias', '{}'::jsonb, 'itens', '[]'::jsonb,
  'conferidos', '[]'::jsonb, 'pendencias', jsonb_build_array(jsonb_build_object('codigo', 'cbs_diferente', 'severidade', 'corrigir',
  'item', 1, 'campo', 'vCBS', 'impactoCentavos', '100', 'dados', '{}'::jsonb, 'chaveDaCausa', 'k'))));
select is((select pendencias_abertas from public.analise_atual), 1, 'antes: uma pendência aberta');
update public.nota set situacao = 'cancelada' where id = '2a000000-0000-4000-8000-000000000069';
select is((select situacao::text from public.pendencia), 'obsoleta', 'cancelar a nota deixa a pendência obsoleta');
select is((select pendencias_abertas from public.analise_atual), 0, 'a contagem da nota é refeita');
select is((select pendencias_abertas from public.causa), 0, 'e a da causa');
select is((select situacao::text from public.causa), 'obsoleta', 'causa sem pendência aberta fica obsoleta');
select is((select count(*)::int from public.placar_dos_clientes(null, null, null) where cliente_id = 'ca000000-0000-4000-8000-000000000069' and notas_conferidas > 0), 0, 'a nota cancelada sai das métricas');
update public.nota set situacao = 'cancelada' where id = '2a000000-0000-4000-8000-000000000069';
select is((select situacao::text from public.pendencia), 'obsoleta', 'cancelar de novo não muda nada');

-- Referência: a pessoa logada lê; ninguém escreve pela API
-- A migração já traz a linha nacional de 2027; sem limpar, ela empataria com a deste teste.
delete from public.aliquota_referencia;
insert into public.aliquota_referencia (vigencia_inicio, uf, cbs, ibs_estadual, ibs_municipal, fonte) values
  ('2027-01-01', 'SP', 8.8, 0.1, 0.0, 'teste69'),
  ('2027-01-01', null, 8.0, 0.1, 0.0, 'teste69-nacional');
insert into public.aliquota_referencia (vigencia_inicio, municipio_ibge, cbs, ibs_estadual, ibs_municipal, fonte) values
  ('2027-01-01', '3550308', 9.0, 0.1, 0.5, 'teste69-municipio');
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000069","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.aliquota_referencia where fonte like 'teste69%'), 3, 'pessoa logada lê a referência');
select throws_ok($$insert into public.aliquota_referencia (vigencia_inicio, cbs, ibs_estadual, ibs_municipal, fonte) values ('2027-01-01', 1, 1, 1, 'x')$$, '42501', null, 'e não escreve');
select throws_ok($$update public.aliquota_referencia set cbs = 0$$, '42501', null, 'nem atualiza');
reset role;

-- Contexto: município vence UF, UF vence o nacional
select is((public.contexto_da_analise('2a000000-0000-4000-8000-000000000069')->'referencia2027'->>'cbs'), '9.0000', 'a referência do município vence');
select is(privado.referencia_vigente('2027-03-01', 'SP', '3304557')->>'cbs', '8.8000', 'sem município, vale a UF');
select is(privado.referencia_vigente('2027-03-01', 'RJ', '3304557')->>'cbs', '8.0000', 'sem UF, vale a nacional');
select is(privado.referencia_vigente('2026-12-31', 'SP', '3550308'), null, 'antes da vigência, nada');
select is((public.contexto_da_analise('2a000000-0000-4000-8000-000000000069')->>'referencia'), null, 'nota de 2026 não usa referência');

select * from finish();
rollback;
