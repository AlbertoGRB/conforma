-- consumir_limite: conta, recusa ao passar do máximo, zera na janela seguinte e aguenta chamadas paralelas.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- ---------- contagem ----------
select is((select permitido from privado.consumir_limite('t:conta', 3, 60)), true, '1a chamada passa');
select is((select restante from privado.consumir_limite('t:conta', 3, 60)), 1, '2a chamada: restam 1');
select is((select restante from privado.consumir_limite('t:conta', 3, 60)), 0, '3a chamada: restam 0');

select is((select permitido from privado.consumir_limite('t:conta', 3, 60)), false, '4a chamada passa do máximo e é recusada');
select is((select restante from privado.consumir_limite('t:conta', 3, 60)), 0, 'o restante não fica negativo');
select cmp_ok((select reinicia_em from privado.consumir_limite('t:conta', 3, 60)), '>', now(), 'reinicia_em está no futuro');
select cmp_ok((select reinicia_em from privado.consumir_limite('t:conta', 3, 60)), '<=', now() + interval '61 seconds', 'reinicia_em respeita a janela');
select is((select contagem from privado.limite_taxa where chave = 't:conta'), 4, 'a contagem para em máximo + 1');

select is((select permitido from privado.consumir_limite('t:outra-chave', 3, 60)), true, 'outra chave tem a própria conta');

-- ---------- janela seguinte ----------
update privado.limite_taxa set janela_inicio = janela_inicio - interval '61 seconds' where chave = 't:conta';
select is((select permitido from privado.consumir_limite('t:conta', 3, 60)), true, 'passada a janela, volta a permitir');
select is((select contagem from privado.limite_taxa where chave = 't:conta'), 1, 'e a contagem recomeça em 1');

-- janela ainda aberta não zera
update privado.limite_taxa set janela_inicio = janela_inicio - interval '30 seconds' where chave = 't:conta';
select is((select restante from privado.consumir_limite('t:conta', 3, 60)), 1, 'janela aberta continua contando');

-- ---------- parâmetros ----------
select throws_ok($$select * from privado.consumir_limite('', 3, 60)$$, '22023', 'limite_parametros_invalidos', 'recusa chave vazia');
select throws_ok($$select * from privado.consumir_limite('t:x', 0, 60)$$, '22023', 'limite_parametros_invalidos', 'recusa máximo zero');
select throws_ok($$select * from privado.consumir_limite('t:x', 3, 0)$$, '22023', 'limite_parametros_invalidos', 'recusa janela zero');
select throws_ok($$select * from privado.consumir_limite(null, 3, 60)$$, '22023', 'limite_parametros_invalidos', 'recusa chave nula');

-- ---------- quem pode chamar ----------
set local role service_role;
select is((select permitido from public.consumir_limite('t:servico', 2, 60)), true, 'service_role chama o wrapper');
select throws_ok($$select * from privado.limite_taxa$$, '42501', null, 'nem o service_role lê a tabela direto');
reset role;

set local role authenticated;
select throws_ok($$select * from public.consumir_limite('t:x', 3, 60)$$, '42501', null, 'authenticated não chama o wrapper');
select throws_ok($$select * from privado.consumir_limite('t:x', 3, 60)$$, '42501', null, 'authenticated não chama a função privada');
select throws_ok($$select * from privado.limite_taxa$$, '42501', null, 'authenticated não lê a tabela');
reset role;

set local role anon;
select throws_ok($$select * from public.consumir_limite('t:x', 3, 60)$$, '42501', null, 'anon não chama o wrapper');
reset role;

-- ---------- chamadas paralelas ----------
-- Cada conexão do dblink é outra sessão com commit próprio: é o único jeito de provar
-- a atomicidade dentro do pgTAP. A chave leva um sufixo aleatório e é apagada no fim.
create extension if not exists dblink with schema extensions;

do $$
declare
  chave text := 'paralelo:' || gen_random_uuid()::text;
  conexao text;
  permitidas int := 0;
  recusadas int := 0;
  r record;
  total constant int := 16;
  -- pelo IP do servidor o dblink pede senha (por localhost a regra do pg_hba é trust e ele recusa)
  destino text := format('host=%s port=5432 dbname=postgres user=postgres password=postgres', inet_server_addr());
begin
  perform set_config('testes.chave', chave, true);
  for i in 1..total loop
    conexao := 'c' || i;
    perform extensions.dblink_connect(conexao, destino);
    perform extensions.dblink_send_query(conexao,
      format('select permitido from privado.consumir_limite(%L, 5, 60)', chave));
  end loop;
  for i in 1..total loop
    conexao := 'c' || i;
    for r in select * from extensions.dblink_get_result(conexao) as t(permitido boolean) loop
      if r.permitido then permitidas := permitidas + 1; else recusadas := recusadas + 1; end if;
    end loop;
    perform extensions.dblink_disconnect(conexao);
  end loop;
  perform set_config('testes.permitidas', permitidas::text, true);
  perform set_config('testes.recusadas', recusadas::text, true);
  -- o commit das conexões do dblink não é desfeito pelo rollback do teste
  perform extensions.dblink_exec(destino,
    format('delete from privado.limite_taxa where chave = %L', chave));
end;
$$;

select is(current_setting('testes.permitidas')::int, 5, '16 chamadas simultâneas, máximo 5: passam exatamente 5');
select is(current_setting('testes.recusadas')::int, 11, 'e as outras 11 são recusadas');

select * from finish();
rollback;
