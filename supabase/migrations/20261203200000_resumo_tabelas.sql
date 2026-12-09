-- Spec 013 · Resumo da manhã: preferências da própria pessoa, o resumo de cada dia e o token de descadastro.
-- Todas com RLS fechada. A pessoa lê o que é dela; quem grava é o servidor, sempre por função.

/* ---------- Preferências: e-mail e WhatsApp de quem recebe ---------- */

create table public.preferencia_resumo (
  escritorio_id uuid not null,
  usuario_id uuid not null,
  -- sem linha vale o padrão da spec: e-mail ligado
  email_ligado boolean not null default true,
  -- o número da própria pessoa, só com o aceite; sai daqui quando ela o retira ou deixa o escritório
  whatsapp_telefone text check (whatsapp_telefone ~ '^\+[1-9][0-9]{9,14}$'),
  whatsapp_aceite_em timestamptz,
  atualizada_em timestamptz not null default now(),
  primary key (escritorio_id, usuario_id),
  foreign key (escritorio_id, usuario_id)
    references public.membro (escritorio_id, usuario_id) on delete cascade,
  check ((whatsapp_telefone is null) = (whatsapp_aceite_em is null))
);

/* ---------- O resumo de cada pessoa e dia: a chave da idempotência ---------- */

create table public.resumo_da_manha (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null,
  usuario_id uuid not null,
  -- dia de Brasília
  dia date not null,
  -- o texto da IA (ou da reserva); a lista com os links é montada na hora, nunca guardada
  texto text check (length(texto) <= 3000),
  origem_texto text not null check (origem_texto in ('ia', 'reserva')),
  modelo text check (length(modelo) <= 100),
  motivo_reserva text check (length(motivo_reserva) <= 100),
  mensagem_id uuid references public.mensagem (id) on delete set null,
  criado_em timestamptz not null default now(),
  -- a pessoa que é membro de dois escritórios recebe um resumo em cada um
  unique (escritorio_id, usuario_id, dia),
  foreign key (escritorio_id, usuario_id)
    references public.membro (escritorio_id, usuario_id) on delete cascade
);
create index resumo_da_manha_pessoa_idx on public.resumo_da_manha (escritorio_id, usuario_id, dia desc);
create index resumo_da_manha_dia_idx on public.resumo_da_manha (dia);

/* ---------- Descadastro pelo link do e-mail: só o hash, uso único ---------- */

create table public.resumo_descadastro (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  escritorio_id uuid not null,
  usuario_id uuid not null,
  criado_em timestamptz not null default now(),
  expira_em timestamptz not null,
  usado_em timestamptz,
  foreign key (escritorio_id, usuario_id)
    references public.membro (escritorio_id, usuario_id) on delete cascade
);
create index resumo_descadastro_expira_idx on public.resumo_descadastro (expira_em);

/* ---------- Confirmação do número de WhatsApp: só o hash do código, validade curta, poucas tentativas ---------- */

-- O número só entra em preferencia_resumo depois que a pessoa digita o código que chegou nele.
-- Um pedido ativo por pessoa e escritório: pedir de novo troca o anterior.
create table public.resumo_codigo_whatsapp (
  escritorio_id uuid not null,
  usuario_id uuid not null,
  whatsapp_telefone text not null check (whatsapp_telefone ~ '^\+[1-9][0-9]{9,14}$'),
  codigo_hash text not null check (codigo_hash ~ '^[0-9a-f]{64}$'),
  -- a mensagem que levou o código: o texto dela é apagado assim que o número é confirmado
  mensagem_id uuid references public.mensagem (id) on delete set null,
  tentativas integer not null default 0 check (tentativas between 0 and 5),
  criado_em timestamptz not null default now(),
  expira_em timestamptz not null,
  primary key (escritorio_id, usuario_id),
  foreign key (escritorio_id, usuario_id)
    references public.membro (escritorio_id, usuario_id) on delete cascade
);
create index resumo_codigo_whatsapp_expira_idx on public.resumo_codigo_whatsapp (expira_em);

alter table public.preferencia_resumo enable row level security;
alter table public.resumo_da_manha enable row level security;
alter table public.resumo_descadastro enable row level security;
alter table public.resumo_codigo_whatsapp enable row level security;

revoke all on public.preferencia_resumo, public.resumo_da_manha, public.resumo_descadastro,
  public.resumo_codigo_whatsapp from anon, authenticated;

-- resumo_descadastro é só do servidor (worker e rota pública, com service_role): a política fecha de propósito.
create policy resumo_descadastro_ninguem on public.resumo_descadastro for select to authenticated
  using (false);
-- O código também: nem a própria pessoa lê o hash dele ou o número que ainda espera confirmação.
create policy resumo_codigo_whatsapp_ninguem on public.resumo_codigo_whatsapp for select to authenticated
  using (false);

-- Só a própria pessoa lê, e só no escritório em que ainda é membro.
create policy preferencia_resumo_select on public.preferencia_resumo for select to authenticated
  using (usuario_id = (select auth.uid()) and escritorio_id in (select privado.escritorios_do_usuario()));
create policy resumo_da_manha_select on public.resumo_da_manha for select to authenticated
  using (usuario_id = (select auth.uid()) and escritorio_id in (select privado.escritorios_do_usuario()));

-- O texto do dia vai para a tela; a mensagem e o motivo da reserva ficam só com o servidor.
grant select on public.preferencia_resumo to authenticated;
grant select (id, escritorio_id, usuario_id, dia, texto, origem_texto, criado_em)
  on public.resumo_da_manha to authenticated;

grant select, insert, update, delete on public.preferencia_resumo, public.resumo_da_manha,
  public.resumo_descadastro, public.resumo_codigo_whatsapp to service_role;
