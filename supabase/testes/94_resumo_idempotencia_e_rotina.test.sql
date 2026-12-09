-- Resumo da manhã (013): uma linha por pessoa e dia, destinatários sem o que já saiu, retenção e o job desligado.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000094', 'authenticated', 'authenticated', 'ana94@teste.local', now(), '{}'),
  ('00000000-0000-0000-0000-000000000000', 'a2000000-0000-4000-8000-000000000094', 'authenticated', 'authenticated', 'beto94@teste.local', now(), '{}');
insert into public.escritorio (id, cnpj, nome) values ('ea000000-0000-4000-8000-000000000094', '91900002000192', 'Escritorio A');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000094', 'a1000000-0000-4000-8000-000000000094', 'dono', 'Ana'),
  ('ea000000-0000-4000-8000-000000000094', 'a2000000-0000-4000-8000-000000000094', 'analista', 'Beto');
insert into public.preferencia_resumo (escritorio_id, usuario_id, email_ligado, whatsapp_telefone, whatsapp_aceite_em) values
  ('ea000000-0000-4000-8000-000000000094', 'a2000000-0000-4000-8000-000000000094', false, '+5511900000094', now());

create function pg_temp.destinatarios(p_dia date) returns table (usuario_id uuid, email_ligado boolean, whatsapp_ligado boolean, resumo_id uuid)
language sql as $$
  select d.usuario_id, d.email_ligado, d.whatsapp_ligado, d.resumo_id from public.destinatarios_do_resumo(p_dia) d
  where d.escritorio_id = 'ea000000-0000-4000-8000-000000000094' order by d.usuario_id
$$;

select is((select count(*)::int from pg_temp.destinatarios('2026-12-03')), 2, 'os dois membros da conta em teste são destinatários');
select is((select email_ligado from pg_temp.destinatarios('2026-12-03') where usuario_id = 'a1000000-0000-4000-8000-000000000094'), true, 'quem não escolheu nada recebe por e-mail');
select is((select whatsapp_ligado from pg_temp.destinatarios('2026-12-03') where usuario_id = 'a2000000-0000-4000-8000-000000000094'), true, 'quem cadastrou o número tem o WhatsApp ligado');
select is((select email_ligado from pg_temp.destinatarios('2026-12-03') where usuario_id = 'a2000000-0000-4000-8000-000000000094'), false, 'e o e-mail desligado');

-- Gravar duas vezes o mesmo dia devolve a mesma linha e não duplica
create temp table ids as select
  public.gravar_resumo_do_dia('ea000000-0000-4000-8000-000000000094', 'a1000000-0000-4000-8000-000000000094', '2026-12-03', 'Primeiro texto', 'ia', 'gpt-5.4-mini', null) as primeiro,
  public.gravar_resumo_do_dia('ea000000-0000-4000-8000-000000000094', 'a1000000-0000-4000-8000-000000000094', '2026-12-03', 'Segundo texto', 'reserva', null, 'desligada') as segundo;
select is((select primeiro = segundo from ids), true, 'a segunda gravação devolve a mesma linha');
select is((select count(*)::int from public.resumo_da_manha where usuario_id = 'a1000000-0000-4000-8000-000000000094'), 1, 'uma linha por pessoa e dia');
select is((select texto from public.resumo_da_manha where usuario_id = 'a1000000-0000-4000-8000-000000000094'), 'Primeiro texto', 'o primeiro texto fica: a IA não é chamada duas vezes');

-- A mesma pessoa em dois escritórios recebe um resumo em cada um, no mesmo dia
insert into public.escritorio (id, cnpj, nome) values ('eb000000-0000-4000-8000-000000000094', '91900002000354', 'Escritorio B');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('eb000000-0000-4000-8000-000000000094', 'a1000000-0000-4000-8000-000000000094', 'analista', 'Ana');
create temp table ids_b as select
  public.gravar_resumo_do_dia('eb000000-0000-4000-8000-000000000094', 'a1000000-0000-4000-8000-000000000094', '2026-12-03', 'Texto do B', 'ia', null, null) as id;
select is((select id <> (select primeiro from ids) from ids_b), true, 'o segundo escritório grava o próprio resumo do mesmo dia');
select is((select count(*)::int from public.resumo_da_manha where usuario_id = 'a1000000-0000-4000-8000-000000000094' and dia = '2026-12-03'), 2, 'uma linha por escritório, pessoa e dia');
select is(public.gravar_resumo_do_dia('eb000000-0000-4000-8000-000000000094', 'a1000000-0000-4000-8000-000000000094', '2026-12-03', 'Outro', 'ia', null, null), (select id from ids_b), 'e repetir no segundo escritório devolve a linha dele');

-- Gravado mas ainda sem mensagem: continua na fila do worker, já com o texto
select is((select texto from pg_temp.destinatarios('2026-12-03') d join public.resumo_da_manha r on r.id = d.resumo_id where d.usuario_id = 'a1000000-0000-4000-8000-000000000094'), 'Primeiro texto', 'sem mensagem, o destinatário volta com o texto já gravado');

-- Ligado à mensagem, sai da lista
insert into public.mensagem (id, escritorio_id, tipo, membro_usuario_id, destino_mascarado, destino_hash, chave_deduplicacao, assunto, texto) values
  ('d1000000-0000-4000-8000-000000000094', 'ea000000-0000-4000-8000-000000000094', 'resumo_manha', 'a1000000-0000-4000-8000-000000000094', 'a***@teste.local', repeat('a', 64), 'resumo:a:2026-12-03', 'Resumo', 'Texto');
select is(public.ligar_resumo_a_mensagem((select primeiro from ids), 'd1000000-0000-4000-8000-000000000094'), true, 'liga o resumo à mensagem');
select is(public.ligar_resumo_a_mensagem((select primeiro from ids), gen_random_uuid()), false, 'mensagem que não existe não liga');
select is((select count(*)::int from pg_temp.destinatarios('2026-12-03')), 1, 'rodar de novo não traz quem já recebeu');
select is((select count(*)::int from pg_temp.destinatarios('2026-12-04')), 2, 'no dia seguinte voltam os dois');

-- Conta suspensa não recebe
update public.assinatura set situacao = 'suspensa' where escritorio_id = 'ea000000-0000-4000-8000-000000000094';
select is((select count(*)::int from pg_temp.destinatarios('2026-12-04')), 0, 'conta suspensa não recebe resumo');
update public.assinatura set situacao = 'teste' where escritorio_id = 'ea000000-0000-4000-8000-000000000094';

-- Retenção de 90 dias
insert into public.resumo_da_manha (escritorio_id, usuario_id, dia, texto, origem_texto, criado_em) values
  ('ea000000-0000-4000-8000-000000000094', 'a2000000-0000-4000-8000-000000000094', '2026-08-01', 'Antigo', 'ia', now() - interval '91 days'),
  ('ea000000-0000-4000-8000-000000000094', 'a2000000-0000-4000-8000-000000000094', '2026-11-30', 'Recente', 'ia', now() - interval '3 days');
select ok(public.apagar_resumos_antigos(90) >= 1, 'a limpeza apaga o que passa de 90 dias');
select is((select count(*)::int from public.resumo_da_manha where usuario_id = 'a2000000-0000-4000-8000-000000000094'), 1, 'e deixa o recente');

-- O job
select is((select count(*)::int from cron.job where jobname = 'resumo-da-manha'), 1, 'o job existe');
select is((select schedule from cron.job where jobname = 'resumo-da-manha'), '30 10 * * 1-5', 'às 10h30 UTC (7h30 de Brasília), de segunda a sexta');
select is((select count(*)::int from cron.job where jobname = 'resumo-da-manha' and active), 0, 'e nasce desligado');
select matches((select command from cron.job where jobname = 'resumo-da-manha'), 'resumo_da_manha', 'e enfileira a rotina certa');

select * from finish();
rollback;
