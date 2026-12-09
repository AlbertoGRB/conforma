-- Resumo da manhã (013): o número de WhatsApp só vale depois do código lido no próprio aparelho.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000095', 'authenticated', 'authenticated', 'ana95@teste.local', now(), '{}'),
  ('00000000-0000-0000-0000-000000000000', 'a2000000-0000-4000-8000-000000000095', 'authenticated', 'authenticated', 'fora95@teste.local', now(), '{}');
insert into public.escritorio (id, cnpj, nome) values ('ea000000-0000-4000-8000-000000000095', '91900095000155', 'Escritorio A');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000095', 'a1000000-0000-4000-8000-000000000095', 'analista', 'Ana');

create function pg_temp.pedir(p_telefone text, p_hash text, p_minutos integer default 10) returns boolean language sql as $$
  select public.guardar_codigo_do_resumo('ea000000-0000-4000-8000-000000000095', 'a1000000-0000-4000-8000-000000000095', p_telefone, p_hash, p_minutos)
$$;
create function pg_temp.confirmar(p_hash text) returns text language sql as $$
  select public.confirmar_telefone_do_resumo('ea000000-0000-4000-8000-000000000095', 'a1000000-0000-4000-8000-000000000095', p_hash)
$$;
create function pg_temp.canais() returns jsonb language sql as $$
  select public.canais_do_resumo('ea000000-0000-4000-8000-000000000095', 'a1000000-0000-4000-8000-000000000095')
$$;

-- Pedido guardado, número ainda não vale
select is(pg_temp.pedir('+5511900000095', repeat('a', 64)), true, 'o pedido de código é guardado');
select is((select count(*)::int from public.preferencia_resumo where escritorio_id = 'ea000000-0000-4000-8000-000000000095'), 0, 'o número não entra nas preferências antes do código');
select is(pg_temp.canais() -> 'telefone', 'null'::jsonb, 'e o canal WhatsApp conta como desligado');
select is((select count(*)::int from public.destinatarios_do_resumo('2026-12-03') where usuario_id = 'a1000000-0000-4000-8000-000000000095' and whatsapp_ligado), 0, 'o worker também vê o WhatsApp desligado');
select is((select codigo_hash from public.resumo_codigo_whatsapp where escritorio_id = 'ea000000-0000-4000-8000-000000000095'), repeat('a', 64), 'só o hash do código vai ao banco');
select is((select expira_em > now() + interval '9 minutes' and expira_em <= now() + interval '10 minutes' from public.resumo_codigo_whatsapp where escritorio_id = 'ea000000-0000-4000-8000-000000000095'), true, 'e vale 10 minutos');

-- Código errado conta tentativa; o certo confirma
select is(pg_temp.confirmar(repeat('f', 64)), 'invalido', 'código errado é recusado');
select is((select tentativas from public.resumo_codigo_whatsapp where escritorio_id = 'ea000000-0000-4000-8000-000000000095'), 1, 'e a tentativa fica gravada');
select is(pg_temp.confirmar(repeat('a', 64)), 'confirmado', 'o código certo confirma');
select is(pg_temp.canais() ->> 'telefone', '+5511900000095', 'só então o canal WhatsApp liga');
select isnt((select whatsapp_aceite_em from public.preferencia_resumo where escritorio_id = 'ea000000-0000-4000-8000-000000000095'), null, 'com a hora da confirmação');
select is((select count(*)::int from public.resumo_codigo_whatsapp where escritorio_id = 'ea000000-0000-4000-8000-000000000095'), 0, 'e o pedido some: o código vale uma vez');
select is(pg_temp.confirmar(repeat('a', 64)), 'sem_pedido', 'usar de novo o mesmo código não funciona');

-- No máximo 5 tentativas por código
select pg_temp.pedir('+5511900000096', repeat('1', 64));
select is(pg_temp.confirmar(repeat('2', 64)), 'invalido', 'tentativa 1');
select pg_temp.confirmar(repeat('2', 64));
select pg_temp.confirmar(repeat('2', 64));
select is(pg_temp.confirmar(repeat('2', 64)), 'invalido', 'tentativa 4');
select is(pg_temp.confirmar(repeat('2', 64)), 'esgotado', 'a quinta errada esgota o código');
select is(pg_temp.confirmar(repeat('1', 64)), 'esgotado', 'e nem o código certo vale depois disso');
select is(pg_temp.canais() -> 'telefone', 'null'::jsonb, 'e o WhatsApp segue desligado: pedir código para outro número desconfirmou o de antes');

-- Um pedido novo, agora completo, confirma o número de novo
select pg_temp.pedir('+5511900000095', repeat('a', 64));
select is(pg_temp.confirmar(repeat('a', 64)), 'confirmado', 'um pedido novo zera as tentativas e confirma');

-- Trocar o número desconfirma o de antes, e o novo só vale com o novo código
select is(pg_temp.pedir('+5511900000097', repeat('3', 64)), true, 'pedir código para outro número');
select is(pg_temp.canais() -> 'telefone', 'null'::jsonb, 'desconfirma o número anterior: o resumo volta para o e-mail');
select is((select tentativas from public.resumo_codigo_whatsapp where escritorio_id = 'ea000000-0000-4000-8000-000000000095'), 0, 'e o pedido novo zera as tentativas');
select is((select count(*)::int from public.resumo_codigo_whatsapp where escritorio_id = 'ea000000-0000-4000-8000-000000000095'), 1, 'um código ativo por pessoa: o anterior foi trocado');
select is(pg_temp.confirmar(repeat('1', 64)), 'invalido', 'o código do pedido anterior não vale mais');
select is(pg_temp.confirmar(repeat('3', 64)), 'confirmado', 'o novo vale');
select is(pg_temp.canais() ->> 'telefone', '+5511900000097', 'e o número novo fica ativo');

-- Expirado
select pg_temp.pedir('+5511900000098', repeat('4', 64));
update public.resumo_codigo_whatsapp set expira_em = now() - interval '1 second';
select is(pg_temp.confirmar(repeat('4', 64)), 'expirado', 'depois de 10 minutos o código expira, mesmo certo');
select is(pg_temp.canais() -> 'telefone', 'null'::jsonb, 'e nada fica ligado: o número de antes já tinha sido desconfirmado pelo pedido');
select is((select count(*)::int from public.resumo_codigo_whatsapp where escritorio_id = 'ea000000-0000-4000-8000-000000000095'), 0, 'o pedido vencido é apagado');

-- O texto da mensagem com o código sai do banco assim que o número é confirmado
insert into public.mensagem (id, escritorio_id, tipo, canal, destino_mascarado, destino_hash, chave_deduplicacao, texto) values
  ('d1000000-0000-4000-8000-000000000095', 'ea000000-0000-4000-8000-000000000095', 'teste', 'whatsapp', '+55*******98', repeat('a', 64), 'codigo-resumo-x', 'Seu código: 123456');
select pg_temp.pedir('+5511900000098', repeat('5', 64));
select is(public.ligar_codigo_do_resumo_a_mensagem('ea000000-0000-4000-8000-000000000095', 'a1000000-0000-4000-8000-000000000095', 'd1000000-0000-4000-8000-000000000095'), true, 'liga o pedido à mensagem que levou o código');
select is(public.ligar_codigo_do_resumo_a_mensagem('ea000000-0000-4000-8000-000000000095', 'a1000000-0000-4000-8000-000000000095', gen_random_uuid()), false, 'mensagem que não existe não liga');
select pg_temp.confirmar(repeat('5', 64));
select is((select texto from public.mensagem where id = 'd1000000-0000-4000-8000-000000000095'), null, 'confirmado, o texto com o código é apagado');

-- A limpeza apaga o texto de código que ninguém confirmou
insert into public.mensagem (id, escritorio_id, tipo, canal, destino_mascarado, destino_hash, chave_deduplicacao, texto, criada_em) values
  ('d2000000-0000-4000-8000-000000000095', 'ea000000-0000-4000-8000-000000000095', 'teste', 'whatsapp', '+55*******98', repeat('a', 64), 'codigo-resumo-y', 'Seu código: 654321', now() - interval '2 hours');
select public.apagar_resumos_antigos(90);
select is((select texto from public.mensagem where id = 'd2000000-0000-4000-8000-000000000095'), null, 'a limpeza apaga o texto de um código nunca confirmado');

-- Quem não é membro não tem pedido
select is(public.guardar_codigo_do_resumo('ea000000-0000-4000-8000-000000000095', 'a2000000-0000-4000-8000-000000000095', '+5511900000099', repeat('6', 64), 10), false, 'quem não é do escritório não pede código');

-- Sair do escritório leva o número e o pedido junto
select pg_temp.pedir('+5511900000099', repeat('7', 64));
delete from public.membro where escritorio_id = 'ea000000-0000-4000-8000-000000000095' and usuario_id = 'a1000000-0000-4000-8000-000000000095';
select is((select count(*)::int from public.preferencia_resumo where escritorio_id = 'ea000000-0000-4000-8000-000000000095'), 0, 'deixar o escritório apaga o número');
select is((select count(*)::int from public.resumo_codigo_whatsapp where escritorio_id = 'ea000000-0000-4000-8000-000000000095'), 0, 'e o pedido de código');

select * from finish();
rollback;
