-- Resumo da manhã (013): a montagem respeita o responsável e o papel, ignora o que não é novo e o simulado.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000091', 'authenticated', 'authenticated', 'dono91@teste.local', now(), '{}'),
  ('00000000-0000-0000-0000-000000000000', 'a2000000-0000-4000-8000-000000000091', 'authenticated', 'authenticated', 'ana91@teste.local', now(), '{}'),
  ('00000000-0000-0000-0000-000000000000', 'a3000000-0000-4000-8000-000000000091', 'authenticated', 'authenticated', 'beto91@teste.local', now(), '{}'),
  ('00000000-0000-0000-0000-000000000000', 'a4000000-0000-4000-8000-000000000091', 'authenticated', 'authenticated', 'leitura91@teste.local', now(), '{}'),
  ('00000000-0000-0000-0000-000000000000', 'a5000000-0000-4000-8000-000000000091', 'authenticated', 'authenticated', 'dono-b91@teste.local', now(), '{}');
insert into public.escritorio (id, cnpj, nome) values
  ('ea000000-0000-4000-8000-000000000091', '91900001000148', 'Escritorio A'),
  ('eb000000-0000-4000-8000-000000000091', '91900002000192', 'Escritorio B');
insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('ea000000-0000-4000-8000-000000000091', 'a1000000-0000-4000-8000-000000000091', 'dono', 'Dono'),
  ('ea000000-0000-4000-8000-000000000091', 'a2000000-0000-4000-8000-000000000091', 'analista', 'Ana'),
  ('ea000000-0000-4000-8000-000000000091', 'a3000000-0000-4000-8000-000000000091', 'analista', 'Beto'),
  ('ea000000-0000-4000-8000-000000000091', 'a4000000-0000-4000-8000-000000000091', 'leitura', 'Leitura'),
  ('eb000000-0000-4000-8000-000000000091', 'a5000000-0000-4000-8000-000000000091', 'dono', 'Dono B');

-- C1 é da Ana, C2 do Beto, C3 não tem responsável, C4 é da Ana mas está pausado, C5 é do Beto e do outro escritório tem C6.
insert into public.cliente (id, escritorio_id, cnpj, razao_social, situacao, responsavel_id, origem) values
  ('c1000000-0000-4000-8000-000000000091', 'ea000000-0000-4000-8000-000000000091', '91900003000137', 'Cliente Da Ana', 'ativo', 'a2000000-0000-4000-8000-000000000091', 'manual'),
  ('c2000000-0000-4000-8000-000000000091', 'ea000000-0000-4000-8000-000000000091', '91900004000181', 'Cliente Do Beto', 'ativo', 'a3000000-0000-4000-8000-000000000091', 'manual'),
  ('c3000000-0000-4000-8000-000000000091', 'ea000000-0000-4000-8000-000000000091', '91900005000126', 'Cliente Sem Dono', 'ativo', null, 'manual'),
  ('c4000000-0000-4000-8000-000000000091', 'ea000000-0000-4000-8000-000000000091', '91900006000170', 'Cliente Pausado', 'pausado', 'a2000000-0000-4000-8000-000000000091', 'manual'),
  ('c6000000-0000-4000-8000-000000000091', 'eb000000-0000-4000-8000-000000000091', '91900007000115', 'Cliente Do Outro', 'ativo', null, 'manual');

insert into public.nota (id, escritorio_id, cliente_id, chave, modelo, numero, serie, emitida_em, competencia,
  situacao, assinatura, valor_total, caminho_xml, lida, versao_leitor)
select ('2a00000' || n || '-0000-4000-8000-000000000091')::uuid,
  case when n = 6 then 'eb000000-0000-4000-8000-000000000091' else 'ea000000-0000-4000-8000-000000000091' end::uuid,
  ('c' || n || '000000-0000-4000-8000-000000000091')::uuid,
  '3526119100000300018055001000000' || lpad(n::text, 4, '0') || '1000000001', 'nfe', n::text, '1',
  now() - interval '2 days', date_trunc('month', now())::date, 'lida', 'valida', 100.00, 'a.xml', '{}', '2.0.0'
from generate_series(1, 6) n where n <> 5;
insert into public.analise (id, escritorio_id, cliente_id, nota_id, resultado, versao_regras, versao_motor, versao_motor_chave,
  versao_leitor, entrada_hash, conferencias, itens)
select ('aa00000' || n || '-0000-4000-8000-000000000091')::uuid, nota.escritorio_id, nota.cliente_id, nota.id,
  'com_pendencia', '1.0.0', '{}', 'k', '2.0.0', repeat('a', 64), '{}', '[]'
from public.nota nota, generate_series(1, 6) n
where nota.id = ('2a00000' || n || '-0000-4000-8000-000000000091')::uuid;

-- causas: K1 (Ana, bloqueia, 6 notas), K2 (Beto, corrigir, 2), K3 (sem dono, revisar, 1), K4 (pausado),
-- K6 (outro escritório), K7 (da Ana, mas simulada) e K8 (da Ana, aberta, com pendência de cinco dias atrás)
insert into public.causa (id, escritorio_id, cliente_id, codigo, chave, severidade, simulado, pendencias_abertas, pendencias_total, notas_abertas) values
  ('f1000000-0000-4000-8000-000000000091', 'ea000000-0000-4000-8000-000000000091', 'c1000000-0000-4000-8000-000000000091', 'base_diferente', 'k1', 'bloqueia', false, 6, 6, 6),
  ('f2000000-0000-4000-8000-000000000091', 'ea000000-0000-4000-8000-000000000091', 'c2000000-0000-4000-8000-000000000091', 'base_diferente', 'k2', 'corrigir', false, 2, 2, 2),
  ('f3000000-0000-4000-8000-000000000091', 'ea000000-0000-4000-8000-000000000091', 'c3000000-0000-4000-8000-000000000091', 'base_diferente', 'k3', 'revisar', false, 1, 1, 1),
  ('f4000000-0000-4000-8000-000000000091', 'ea000000-0000-4000-8000-000000000091', 'c4000000-0000-4000-8000-000000000091', 'base_diferente', 'k4', 'bloqueia', false, 1, 1, 1),
  ('f6000000-0000-4000-8000-000000000091', 'eb000000-0000-4000-8000-000000000091', 'c6000000-0000-4000-8000-000000000091', 'base_diferente', 'k6', 'bloqueia', false, 1, 1, 1),
  ('f7000000-0000-4000-8000-000000000091', 'ea000000-0000-4000-8000-000000000091', 'c1000000-0000-4000-8000-000000000091', 'base_diferente', 'k7', 'bloqueia', true, 1, 1, 1),
  ('f8000000-0000-4000-8000-000000000091', 'ea000000-0000-4000-8000-000000000091', 'c1000000-0000-4000-8000-000000000091', 'total_nao_fecha', 'k8', 'corrigir', false, 1, 1, 9);
insert into public.pendencia (escritorio_id, cliente_id, nota_id, causa_id, analise_id, primeira_analise_id, codigo, severidade, item, campo, simulado, detectada_em)
select ca.escritorio_id, ca.cliente_id, ('2a00000' || n || '-0000-4000-8000-000000000091')::uuid, ca.id,
  ('aa00000' || n || '-0000-4000-8000-000000000091')::uuid, ('aa00000' || n || '-0000-4000-8000-000000000091')::uuid,
  ca.codigo, ca.severidade, 1, ca.chave, ca.simulado,
  case when ca.id = 'f8000000-0000-4000-8000-000000000091' then now() - interval '5 days' else now() - interval '1 hour' end
from public.causa ca join generate_series(1, 6) n
  on ca.cliente_id = ('c' || n || '000000-0000-4000-8000-000000000091')::uuid
where ca.escritorio_id in ('ea000000-0000-4000-8000-000000000091', 'eb000000-0000-4000-8000-000000000091');

insert into public.nota_faltando (escritorio_id, cliente_id, tipo, modelo, serie, numero_de, numero_ate) values
  ('ea000000-0000-4000-8000-000000000091', 'c1000000-0000-4000-8000-000000000091', 'numeracao', 'nfe', '1', 10, 12),
  ('ea000000-0000-4000-8000-000000000091', 'c2000000-0000-4000-8000-000000000091', 'numeracao', 'nfe', '1', 20, 20),
  ('ea000000-0000-4000-8000-000000000091', 'c2000000-0000-4000-8000-000000000091', 'numeracao', 'nfe', '1', 30, 31);
insert into public.nota_faltando (escritorio_id, cliente_id, tipo, competencia) values
  ('ea000000-0000-4000-8000-000000000091', 'c3000000-0000-4000-8000-000000000091', 'cliente_sem_nota', date_trunc('month', now() - interval '1 month')::date);
insert into public.aviso (escritorio_id, cliente_id, canal_pedido, assunto, origem_texto, editado, id_requisicao, situacao, motivo_falha) values
  ('ea000000-0000-4000-8000-000000000091', 'c1000000-0000-4000-8000-000000000091', 'email', 'Assunto', 'ia', false, 'r91-1', 'falhou', 'nao_enfileirado'),
  ('ea000000-0000-4000-8000-000000000091', 'c3000000-0000-4000-8000-000000000091', 'email', 'Assunto', 'ia', false, 'r91-2', 'falhou', 'nao_enfileirado');
insert into public.quarentena (escritorio_id, origem, motivo, nome_arquivo, caminho, resolvido_em) values
  ('ea000000-0000-4000-8000-000000000091', 'upload', 'assinatura_invalida', 'a.xml', 'q/a', null),
  ('ea000000-0000-4000-8000-000000000091', 'upload', 'assinatura_invalida', 'b.xml', 'q/b', null),
  ('ea000000-0000-4000-8000-000000000091', 'upload', 'assinatura_invalida', 'c.xml', 'q/c', now());

create function pg_temp.hoje() returns date language sql as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;
create function pg_temp.fatos(p_usuario uuid) returns jsonb language sql as $$
  select public.montar_resumo_da_pessoa('ea000000-0000-4000-8000-000000000091', p_usuario, pg_temp.hoje())
$$;

-- Ana: só o cliente dela, sem os itens de conta
select is(pg_temp.fatos('a2000000-0000-4000-8000-000000000091') -> 'pendenciasNovas', '{"bloqueia":1,"corrigir":0,"revisar":0}'::jsonb, 'a Ana vê só a causa nova do cliente dela');
select is(jsonb_array_length(pg_temp.fatos('a2000000-0000-4000-8000-000000000091') -> 'causas'), 1, 'e só ela entra entre as que mais resolvem');
select is(pg_temp.fatos('a2000000-0000-4000-8000-000000000091') #>> '{causas,0,notasAbertas}', '6', 'com as seis notas');
select ok((pg_temp.fatos('a2000000-0000-4000-8000-000000000091') -> 'causas' -> 0) ? 'clienteRegime', 'e o regime do cliente (nulo antes do enquadramento), para o domínio esconder o nome de MEI');
select is(pg_temp.fatos('a2000000-0000-4000-8000-000000000091') ->> 'notasFaltando', '1', 'uma nota faltando, a do cliente dela');
select is(pg_temp.fatos('a2000000-0000-4000-8000-000000000091') ->> 'clientesSemNota', '0', 'o cliente sem nota é de quem não tem dono');
select is(pg_temp.fatos('a2000000-0000-4000-8000-000000000091') ->> 'avisosQueFalharam', '1', 'um aviso que falhou, o do cliente dela');
select is(pg_temp.fatos('a2000000-0000-4000-8000-000000000091') -> 'conta', 'null'::jsonb, 'a analista não vê itens de conta');

-- Beto: o dele, com duas notas faltando
select is(pg_temp.fatos('a3000000-0000-4000-8000-000000000091') -> 'pendenciasNovas', '{"bloqueia":0,"corrigir":1,"revisar":0}'::jsonb, 'o Beto vê só a dele');
select is(pg_temp.fatos('a3000000-0000-4000-8000-000000000091') ->> 'notasFaltando', '2', 'duas notas faltando do Beto');
select is(pg_temp.fatos('a3000000-0000-4000-8000-000000000091') ->> 'avisosQueFalharam', '0', 'e nenhum aviso');

-- Dono: os sem responsável e os itens de conta; não vê os clientes dos outros
select is(pg_temp.fatos('a1000000-0000-4000-8000-000000000091') -> 'pendenciasNovas', '{"bloqueia":0,"corrigir":0,"revisar":1}'::jsonb, 'o dono vê a causa do cliente sem responsável, e não as dos outros');
select is(pg_temp.fatos('a1000000-0000-4000-8000-000000000091') ->> 'clientesSemNota', '1', 'e o cliente sem nota');
select is(pg_temp.fatos('a1000000-0000-4000-8000-000000000091') ->> 'avisosQueFalharam', '1', 'e o aviso do cliente sem responsável');
select is(pg_temp.fatos('a1000000-0000-4000-8000-000000000091') #>> '{conta,lotesEmQuarentena}', '2', 'o dono vê os dois lotes na quarentena (o resolvido fica de fora)');
select is(pg_temp.fatos('a1000000-0000-4000-8000-000000000091') #>> '{conta,situacao}', 'teste', 'e a conta em teste');
select is((pg_temp.fatos('a1000000-0000-4000-8000-000000000091') #>> '{conta,diasRestantes}')::int, 14, 'com os dias que faltam do teste');

-- Leitura sem cliente nenhum recebe tudo zerado
select is(pg_temp.fatos('a4000000-0000-4000-8000-000000000091') -> 'pendenciasNovas', '{"bloqueia":0,"corrigir":0,"revisar":0}'::jsonb, 'quem não tem cliente não tem pendência');
select is(pg_temp.fatos('a4000000-0000-4000-8000-000000000091') -> 'conta', 'null'::jsonb, 'nem item de conta');

-- Fora do escritório não existe resumo
select is(public.montar_resumo_da_pessoa('ea000000-0000-4000-8000-000000000091', 'a5000000-0000-4000-8000-000000000091', pg_temp.hoje()), null, 'quem é de outro escritório não tem resumo aqui');

-- "Novo" é depois do último resumo: com um resumo de ontem gravado agora, nada anterior volta
insert into public.resumo_da_manha (escritorio_id, usuario_id, dia, texto, origem_texto, criado_em) values
  ('ea000000-0000-4000-8000-000000000091', 'a2000000-0000-4000-8000-000000000091', pg_temp.hoje() - 1, 'Bom dia', 'reserva', now() - interval '30 minutes');
select is(pg_temp.fatos('a2000000-0000-4000-8000-000000000091') -> 'pendenciasNovas', '{"bloqueia":0,"corrigir":0,"revisar":0}'::jsonb, 'o que chegou antes do último resumo não é mais novo');
select is(pg_temp.fatos('a2000000-0000-4000-8000-000000000091') ->> 'notasFaltando', '1', 'mas a nota faltando continua na lista');

-- A tela: quem está logado vê o próprio resumo e mais ninguém
set local request.jwt.claims = '{"sub":"a3000000-0000-4000-8000-000000000091","role":"authenticated"}';
set local role authenticated;
select is(public.resumo_de_hoje('ea000000-0000-4000-8000-000000000091') #>> '{papel}', 'analista', 'a tela monta o resumo de quem está logado');
select is(public.resumo_de_hoje('ea000000-0000-4000-8000-000000000091') -> 'pendenciasNovas', '{"bloqueia":0,"corrigir":1,"revisar":0}'::jsonb, 'com os números dele');
select throws_ok($$select public.resumo_de_hoje('eb000000-0000-4000-8000-000000000091')$$, '42501', null, 'e não o de um escritório que não é dele');
select throws_ok($$select public.montar_resumo_da_pessoa('ea000000-0000-4000-8000-000000000091', 'a1000000-0000-4000-8000-000000000091', current_date)$$, '42501', null, 'a função do worker não é da pessoa logada');
reset role;

select * from finish();
rollback;
