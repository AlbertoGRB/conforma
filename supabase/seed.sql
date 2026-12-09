-- Dados de desenvolvimento: escritório fictício "Contábil Aurora". Só roda no Supabase local
-- (`supabase db reset`); a produção nunca recebe este arquivo. Nenhum dado real aqui.
--
-- Pessoas de teste, todas com a mesma senha fictícia, válida só no banco local:
--   dono@aurora.test      senha: aurora-local-2026   (dono)
--   analista@aurora.test  senha: aurora-local-2026   (analista)
--   leitura@aurora.test   senha: aurora-local-2026   (leitura)
-- CNPJs e telefones são inventados; os CNPJs têm dígito verificador válido.

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new
) values
  ('00000000-0000-0000-0000-000000000000', 'a0000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
   'dono@aurora.test', extensions.crypt('aurora-local-2026', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"nome":"Dona Aurora"}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'a0000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated',
   'analista@aurora.test', extensions.crypt('aurora-local-2026', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"nome":"Analista Aurora"}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'a0000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated',
   'leitura@aurora.test', extensions.crypt('aurora-local-2026', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"nome":"Leitura Aurora"}', now(), now(), '', '', '', '');

insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), u.id, u.id::text, 'email',
       jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
       now(), now(), now()
from auth.users u
where u.email like '%@aurora.test';

insert into public.escritorio (id, cnpj, nome, nome_fantasia, cor_marca, email_contato)
values ('e0000000-0000-4000-8000-000000000001', '90000001000129', 'Contábil Aurora Ltda', 'Contábil Aurora',
        '#0F766E', 'contato@aurora.test');

insert into public.membro (escritorio_id, usuario_id, papel, nome_exibicao) values
  ('e0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'dono', 'Dona Aurora'),
  ('e0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002', 'analista', 'Analista Aurora'),
  ('e0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003', 'leitura', 'Leitura Aurora');

insert into public.aceite_termos (escritorio_id, usuario_id, documento, versao)
select 'e0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', d, '2026-11-24'
from unnest(array['termos', 'privacidade', 'dpa']) d;

insert into public.cliente (id, escritorio_id, cnpj, razao_social, nome_fantasia, regime, uf, municipio_ibge,
                            situacao_cadastral, situacao, responsavel_id, origem)
values
  ('c0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', '90000002000173', 'Padaria Exemplo Ltda', 'Padaria Exemplo', 'simples', 'SP', '3550308', 'Ativa', 'ativo', 'a0000000-0000-4000-8000-000000000002', 'cnpj'),
  ('c0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000001', '90000003000118', 'Oficina Modelo Ltda', 'Oficina Modelo', 'simples', 'MG', '3106200', 'Ativa', 'ativo', 'a0000000-0000-4000-8000-000000000002', 'cnpj'),
  ('c0000000-0000-4000-8000-000000000003', 'e0000000-0000-4000-8000-000000000001', '90000004000162', 'Indústria Fictícia S.A.', 'Fictícia', 'regular', 'RS', '4314902', 'Ativa', 'ativo', 'a0000000-0000-4000-8000-000000000001', 'cnpj'),
  ('c0000000-0000-4000-8000-000000000004', 'e0000000-0000-4000-8000-000000000001', '90000005000107', 'Comércio Amostra Ltda', null, 'regular', 'PR', '4106902', 'Ativa', 'ativo', 'a0000000-0000-4000-8000-000000000001', 'manual'),
  ('c0000000-0000-4000-8000-000000000005', 'e0000000-0000-4000-8000-000000000001', '90000006000151', 'Fulano de Teste MEI', null, 'mei', 'BA', '2927408', 'Ativa', 'ativo', null, 'cnpj'),
  ('c0000000-0000-4000-8000-000000000006', 'e0000000-0000-4000-8000-000000000001', '90000007000104', 'Serviços Demonstração Ltda', 'Demonstração', 'simples', 'SC', '4205407', 'Ativa', 'pausado', 'a0000000-0000-4000-8000-000000000002', 'cnpj'),
  ('c0000000-0000-4000-8000-000000000007', 'e0000000-0000-4000-8000-000000000001', '90000008000140', 'Transportes Ensaio Ltda', 'Ensaio', 'regular', 'GO', '5208707', 'Ativa', 'ativo', null, 'cnpj'),
  ('c0000000-0000-4000-8000-000000000008', 'e0000000-0000-4000-8000-000000000001', '90000009000195', 'Clínica Imaginária Ltda', null, 'simples', 'PE', '2611606', 'Baixada', 'arquivado', null, 'manual'),
  ('c0000000-0000-4000-8000-000000000009', 'e0000000-0000-4000-8000-000000000001', '90000010000110', 'Papelaria Sem Nome Ltda', 'Papelaria', null, 'CE', '2304400', 'Ativa', 'ativo', null, 'manual'),
  ('c0000000-0000-4000-8000-000000000010', 'e0000000-0000-4000-8000-000000000001', 'B1C2D3E4F5G679', 'Tecnologia Alfa Numérica Ltda', 'Alfa Numérica', 'regular', 'DF', '5300108', 'Ativa', 'ativo', 'a0000000-0000-4000-8000-000000000001', 'xml');

-- Enquadramento que o contador conhece; os outros ficam no padrão do regime (gatilho cliente_enquadramento).
update public.cliente set enquadramento = 'lucro_real' where id = 'c0000000-0000-4000-8000-000000000003';
update public.cliente set enquadramento = 'lucro_presumido' where id = 'c0000000-0000-4000-8000-000000000004';
update public.cliente set enquadramento = 'simples_hibrido' where id = 'c0000000-0000-4000-8000-000000000002';

insert into public.contato_cliente (escritorio_id, cliente_id, nome, cargo, telefone, email, canal_preferido, recebe_avisos)
values
  ('e0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', 'Contato Padaria', 'Proprietário', '+5511900000001', 'padaria@exemplo.test', 'whatsapp', true),
  ('e0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000002', 'Contato Oficina', 'Gerente', '+5531900000002', 'oficina@exemplo.test', 'email', true),
  ('e0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000003', 'Contato Indústria', 'Financeiro', '+5551900000003', 'financeiro@ficticia.test', 'email', true),
  ('e0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000003', 'Contato Indústria 2', 'Diretoria', '+5551900000004', null, 'whatsapp', false),
  ('e0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000004', 'Contato Comércio', null, '+5541900000005', 'comercio@amostra.test', 'whatsapp', true),
  ('e0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000005', 'Contato MEI', null, '+5571900000006', null, 'whatsapp', true),
  ('e0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000010', 'Contato Tecnologia', 'Sócio', '+5561900000007', 'tecnologia@alfa.test', 'email', true);
