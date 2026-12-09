-- Análise (004), nota faltando: buraco de numeração, reconciliação, ignorada herdada e cliente sem nota.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- O Supabase local é dividido com o e2e e com quem está testando, e as rotinas daqui varrem o banco
-- inteiro: a prova começa sem os escritórios que já estão lá. A transação desfaz tudo no fim.
truncate public.escritorio cascade;

insert into public.escritorio (id, cnpj, nome) values ('ea000000-0000-4000-8000-000000000068', '91000001000191', 'Escritorio A');
insert into public.cliente (id, escritorio_id, cnpj, razao_social, origem) values
  ('ca000000-0000-4000-8000-000000000068', 'ea000000-0000-4000-8000-000000000068', '91000003000180', 'Cliente A', 'manual');

create function pg_temp.nota(p_numero bigint, p_situacao text default 'lida', p_competencia date default '2026-11-01', p_modelo text default 'nfe')
returns void language sql as $$
  insert into public.nota (escritorio_id, cliente_id, chave, modelo, numero, serie, emitida_em, competencia,
    situacao, assinatura, valor_total, caminho_xml, lida, versao_leitor)
  values ('ea000000-0000-4000-8000-000000000068', 'ca000000-0000-4000-8000-000000000068',
    '3526119100000300018055' || p_modelo || lpad(p_numero::text, 9, '0') || lpad(p_competencia::text, 10, '0') || 'x', p_modelo::public.modelo_nota, p_numero::text, '1',
    p_competencia + 5, p_competencia, p_situacao::public.situacao_nota, 'valida', 10, 'a.xml', '{}', '2.0.0');
$$;
create function pg_temp.marca() returns void language sql as $$
  insert into privado.numeracao_pendente values ('ca000000-0000-4000-8000-000000000068', 'nfe', '1') on conflict do nothing;
$$;

-- 18200 e 18202 geram o aviso da 18201
select pg_temp.nota(18200); select pg_temp.nota(18202); select pg_temp.marca();
select is(public.recalcular_numeracao(10), 1, 'a rotina recalcula só a chave marcada');
select is((select count(*)::int from public.nota_faltando where tipo = 'numeracao' and situacao = 'aberta'), 1, 'um aviso aberto');
select is((select numero_de from public.nota_faltando), 18201::bigint, 'falta a 18201 (de)');
select is((select numero_ate from public.nota_faltando), 18201::bigint, 'falta a 18201 (até)');
select is((select count(*)::int from privado.numeracao_pendente), 0, 'a marca some depois de recalcular');
select is(public.recalcular_numeracao(10), 0, 'sem marca, nada a fazer');

-- Mesmo intervalo: o aviso é mantido
select pg_temp.marca(); select public.recalcular_numeracao(10);
select is((select count(*)::int from public.nota_faltando), 1, 'o aviso não duplica');

-- A 18201 chega: o aviso vira chegou
select pg_temp.nota(18201); select pg_temp.marca(); select public.recalcular_numeracao(10);
select is((select situacao::text from public.nota_faltando), 'chegou', 'a chegada fecha o aviso');

-- Nunca extrapola antes do primeiro nem depois do último; nota cancelada conta como emitida; recebida não
select pg_temp.nota(18203, 'cancelada'); select pg_temp.nota(18205, 'recebida'); select pg_temp.marca(); select public.recalcular_numeracao(10);
select is((select count(*)::int from public.nota_faltando where situacao = 'aberta'), 0, 'sem buraco entre 18200 e 18203; a recebida não conta');

-- Intervalo grande vira um aviso só
select pg_temp.nota(1); select pg_temp.nota(1000); select pg_temp.marca(); select public.recalcular_numeracao(10);
select is((select count(*)::int from public.nota_faltando where situacao = 'aberta' and numero_de = 2 and numero_ate = 999), 1, 'intervalo grande: um aviso, sem lista');

-- Intervalo ignorado que encolhe continua ignorado
select pg_temp.nota(2000); select pg_temp.nota(2011); select pg_temp.marca(); select public.recalcular_numeracao(10);
update public.nota_faltando set situacao = 'ignorada', motivo = 'inutilizada' where numero_de = 2001;
select pg_temp.nota(2005); select pg_temp.marca(); select public.recalcular_numeracao(10);
select is((select situacao::text from public.nota_faltando where numero_de = 2001), 'ignorada', 'o trecho de baixo continua ignorado');
select is((select numero_ate from public.nota_faltando where numero_de = 2001), 2004::bigint, 'e encolheu');
select is((select situacao::text || '/' || motivo::text from public.nota_faltando where numero_de = 2006), 'ignorada/inutilizada', 'o intervalo novo contido no ignorado herda o estado e o motivo');

-- Aviso aberto que não existe mais vira chegou, ignorado que some continua ignorado
select pg_temp.nota(2001); select pg_temp.nota(2002); select pg_temp.nota(2003); select pg_temp.nota(2004);
select pg_temp.nota(2006); select pg_temp.nota(2007); select pg_temp.nota(2008); select pg_temp.nota(2009); select pg_temp.nota(2010);
select pg_temp.marca(); select public.recalcular_numeracao(10);
select is((select count(*)::int from public.nota_faltando where numero_de between 2001 and 2006 and situacao = 'ignorada'), 2, 'os ignorados ficam como estão');

-- Cliente sem nota no mês
select pg_temp.nota(5000, 'lida', '2026-09-01'); select pg_temp.nota(5001, 'lida', '2026-08-01', 'nfse');
select is(public.avaliar_clientes_sem_nota('2026-10-15'), 1, 'cliente com nota nos três meses antes e nenhuma em outubro gera o aviso');
select is((select competencia::text from public.nota_faltando where tipo = 'cliente_sem_nota'), '2026-10-01', 'a competência é o primeiro dia do mês');
select is(public.avaliar_clientes_sem_nota('2026-10-15'), 0, 'rodar de novo não duplica');
select pg_temp.nota(5002, 'lida', '2026-10-01', 'nfse');
select public.avaliar_clientes_sem_nota('2026-10-15');
select is((select situacao::text from public.nota_faltando where tipo = 'cliente_sem_nota'), 'chegou', 'a nota da competência fecha o aviso');
select is(public.avaliar_clientes_sem_nota('2027-06-15'), 0, 'sem nota nos três meses antes, sem aviso');
update public.cliente set situacao = 'pausado';
select pg_temp.nota(5003, 'lida', '2026-12-01', 'nfse');
select is(public.avaliar_clientes_sem_nota('2027-01-10'), 0, 'cliente pausado não gera aviso');

-- Quem executa
select is(has_function_privilege('authenticated', 'public.recalcular_numeracao(integer)', 'execute'), false, 'authenticated não roda a rotina');
select is(has_function_privilege('service_role', 'public.avaliar_clientes_sem_nota(date)', 'execute'), true, 'service_role roda');
select is((select count(*)::int from cron.job where jobname in ('varrer-analises', 'conferir-numeracao', 'conferir-cliente-sem-nota') and not active), 3, 'as três rotinas nascem desligadas');

select * from finish();
rollback;
