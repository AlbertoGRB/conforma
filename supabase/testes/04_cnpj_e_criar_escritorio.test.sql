-- CNPJ no banco (numérico e alfanumérico), criar_escritorio e CNPJ repetido.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'dono-a@teste.local', now(), '{"nome":"Dono A"}'),
  ('00000000-0000-0000-0000-000000000000', 'b1000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'dono-b@teste.local', now(), '{"nome":"Dono B"}');

-- ---------- o algoritmo (o mesmo de @conforma/dominio/cnpj) ----------
select is(privado.cnpj_valido('12ABC34501DE35'), true, 'alfanumérico da IN RFB 2.229 é válido');
select is(privado.cnpj_valido('91000001000191'), true, 'numérico válido');
select is(privado.cnpj_valido('12ABC34501DE36'), false, 'alfanumérico com dígito trocado');
select is(privado.cnpj_valido('12ABC34501DE53'), false, 'alfanumérico com dígitos invertidos');
select is(privado.cnpj_valido('91000001000192'), false, 'numérico com dígito trocado');
select is(privado.cnpj_valido('12abc34501de35'), false, 'minúscula é recusada (a normalização é anterior)');
select is(privado.cnpj_valido('1234567890123'), false, '13 posições');
select is(privado.cnpj_valido('912345678901234'), false, '15 posições');
select is(privado.cnpj_valido('11111111111111'), false, 'todos iguais');
select is(privado.cnpj_valido('12ABC34501DEAB'), false, 'dígito verificador não pode ser letra');
select is(privado.cnpj_valido(null), false, 'nulo');

-- ---------- criar_escritorio ----------
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;

select throws_ok($$select public.criar_escritorio('91000001000192', 'Escritório', 'Dona')$$, '22023', 'cnpj_invalido', 'recusa CNPJ numérico com dígito errado');
select throws_ok($$select public.criar_escritorio('12ABC34501DE36', 'Escritório', 'Dona')$$, '22023', 'cnpj_invalido', 'recusa CNPJ alfanumérico com dígito errado');
select throws_ok($$select public.criar_escritorio('123', 'Escritório', 'Dona')$$, '22023', 'cnpj_invalido', 'recusa CNPJ curto');
select throws_ok($$select public.criar_escritorio('91000001000191', '  ', 'Dona')$$, '22023', 'nome_obrigatorio', 'recusa nome vazio');
select is((select count(*)::int from public.escritorio), 0, 'nenhuma tentativa recusada deixou escritório');

select lives_ok($$select public.criar_escritorio('91000001000191', 'Escritório A', 'Dona A')$$, 'cria com CNPJ numérico válido');
select is((select papel::text from public.membro where usuario_id = 'a1000000-0000-4000-8000-000000000001'), 'dono', 'quem criou vira dono');
select is((select nome_exibicao from public.membro where usuario_id = 'a1000000-0000-4000-8000-000000000001'), 'Dona A', 'o nome de exibição fica no membro');

select lives_ok($$select public.criar_escritorio('12abc34501de35', 'Escritório Alfa', 'Dona A')$$, 'cria com CNPJ alfanumérico (minúscula é normalizada)');
select is((select count(*)::int from public.escritorio where cnpj = '12ABC34501DE35'), 1, 'o CNPJ alfanumérico fica em maiúsculas');

select throws_ok($$select public.criar_escritorio('91000001000191', 'Outro', 'Outra')$$, '23505', null, 'o mesmo CNPJ não vira dois escritórios');

-- sem sessão e anon
reset role;
set local request.jwt.claims = '{"role":"authenticated"}';
set local role authenticated;
select throws_ok($$select public.criar_escritorio('91000002000136', 'Sem sessão', 'X')$$, '28000', 'sem_sessao', 'sem usuário na sessão não cria');

reset role;
set local role anon;
select throws_ok($$select public.criar_escritorio('91000002000136', 'Anon', 'X')$$, '42501', null, 'anon não executa criar_escritorio');

-- ---------- mesmo CNPJ de cliente: não repete no escritório, pode em outro ----------
reset role;
set local request.jwt.claims = '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select lives_ok($$select public.criar_escritorio('91000002000136', 'Escritório B', 'Dono B')$$, 'B cria o escritório');

reset role;
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select lives_ok($$insert into public.cliente (escritorio_id, cnpj, razao_social, origem)
  select id, '91000003000180', 'Cliente', 'manual' from public.escritorio where cnpj = '91000001000191'$$, 'A cadastra o cliente');
select throws_ok($$insert into public.cliente (escritorio_id, cnpj, razao_social, origem)
  select id, '91000003000180', 'Cliente de novo', 'manual' from public.escritorio where cnpj = '91000001000191'$$, '23505', null, 'o mesmo CNPJ não entra duas vezes no mesmo escritório');
select throws_ok($$insert into public.cliente (escritorio_id, cnpj, razao_social, origem)
  select id, '91000003000181', 'Dígito errado', 'manual' from public.escritorio where cnpj = '91000001000191'$$, '23514', null, 'cliente com dígito numérico errado é recusado');
select throws_ok($$insert into public.cliente (escritorio_id, cnpj, razao_social, origem)
  select id, '12ABC34501DE36', 'Dígito errado', 'manual' from public.escritorio where cnpj = '91000001000191'$$, '23514', null, 'cliente com dígito alfanumérico errado é recusado');
select throws_ok($$insert into public.cliente (escritorio_id, cnpj, razao_social, origem)
  select id, '91.000.003/0001-80', 'Com máscara', 'manual' from public.escritorio where cnpj = '91000001000191'$$, '23514', null, 'cliente com máscara é recusado: o banco só guarda normalizado');
select lives_ok($$insert into public.cliente (escritorio_id, cnpj, razao_social, origem)
  select id, 'AB12CD34EF5602', 'Cliente alfa', 'manual' from public.escritorio where cnpj = '91000001000191'$$, 'cliente alfanumérico válido entra');

reset role;
set local request.jwt.claims = '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select lives_ok($$insert into public.cliente (escritorio_id, cnpj, razao_social, origem)
  select id, '91000003000180', 'Mesmo CNPJ em outro escritório', 'manual' from public.escritorio where cnpj = '91000002000136'$$, 'o mesmo CNPJ pode existir em escritórios diferentes');

-- telefone E.164 e cor da marca
select lives_ok($$insert into public.contato_cliente (escritorio_id, cliente_id, nome, telefone)
  select escritorio_id, id, 'Contato', '+5511900000001' from public.cliente limit 1$$, 'telefone E.164 entra');
select throws_ok($$insert into public.contato_cliente (escritorio_id, cliente_id, nome, telefone)
  select escritorio_id, id, 'Contato', '(11) 90000-0001' from public.cliente limit 1$$, '23514', null, 'telefone fora do E.164 é recusado');
select throws_ok($$update public.escritorio set cor_marca = 'vermelho'$$, '23514', null, 'cor da marca precisa ser hexadecimal');

select * from finish();
rollback;
