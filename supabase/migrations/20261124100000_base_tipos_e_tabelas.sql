-- Fundação (spec 001): schema privado, tipos e tabelas. RLS e funções vêm nas migrações seguintes.

create extension if not exists citext with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;

-- Nada que nasce aqui fica aberto por padrão para anon ou authenticated.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke execute on functions from public, anon, authenticated;

create schema if not exists privado;
revoke all on schema privado from public, anon;
grant usage on schema privado to authenticated, service_role;

create type public.papel            as enum ('dono', 'analista', 'leitura');
create type public.regime_cliente   as enum ('regular', 'simples', 'mei'); -- regular = Lucro Real ou Presumido
create type public.situacao_cliente as enum ('ativo', 'pausado', 'arquivado');
create type public.origem_cliente   as enum ('manual', 'cnpj', 'xml');
create type public.canal_contato    as enum ('whatsapp', 'email');

-- Mesmo algoritmo de @conforma/dominio/cnpj: cada caractere vale ASCII - 48, módulo 11.
create function privado.cnpj_valido(cnpj text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  pesos1 int[] := array[5,4,3,2,9,8,7,6,5,4,3,2];
  pesos2 int[] := array[6,5,4,3,2,9,8,7,6,5,4,3,2];
  soma int;
  resto int;
  d1 int;
  d2 int;
begin
  if cnpj is null or cnpj !~ '^[0-9A-Z]{12}[0-9]{2}$' or cnpj ~ '^(.)\1{13}$' then
    return false;
  end if;

  soma := 0;
  for i in 1..12 loop
    soma := soma + (ascii(substr(cnpj, i, 1)) - 48) * pesos1[i];
  end loop;
  resto := soma % 11;
  d1 := case when resto < 2 then 0 else 11 - resto end;

  soma := 0;
  for i in 1..12 loop
    soma := soma + (ascii(substr(cnpj, i, 1)) - 48) * pesos2[i];
  end loop;
  soma := soma + d1 * pesos2[13];
  resto := soma % 11;
  d2 := case when resto < 2 then 0 else 11 - resto end;

  return substr(cnpj, 13, 2) = d1::text || d2::text;
end;
$$;

revoke all on function privado.cnpj_valido(text) from public, anon;
grant execute on function privado.cnpj_valido(text) to authenticated, service_role;

create function privado.carimbar_atualizacao()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.atualizado_em := now();
  return new;
end;
$$;

revoke all on function privado.carimbar_atualizacao() from public, anon, authenticated;

create table public.escritorio (
  id uuid primary key default gen_random_uuid(),
  cnpj text not null unique check (privado.cnpj_valido(cnpj)),
  nome text not null check (length(btrim(nome)) between 1 and 200),
  nome_fantasia text check (length(nome_fantasia) <= 200),
  logo_caminho text,
  cor_marca text check (cor_marca ~ '^#[0-9A-Fa-f]{6}$'),
  email_contato text check (length(email_contato) <= 254),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.membro (
  escritorio_id uuid not null references public.escritorio (id) on delete cascade,
  usuario_id uuid not null references auth.users (id) on delete cascade,
  papel public.papel not null,
  nome_exibicao text not null check (length(btrim(nome_exibicao)) between 1 and 200),
  criado_em timestamptz not null default now(),
  primary key (escritorio_id, usuario_id)
);
create index membro_usuario_idx on public.membro (usuario_id);

create table public.convite (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null references public.escritorio (id) on delete cascade,
  email extensions.citext not null check (length(email) <= 254),
  papel public.papel not null,
  token_hash text not null unique,
  expira_em timestamptz not null,
  aceito_em timestamptz,
  cancelado_em timestamptz,
  criado_por uuid references auth.users (id) on delete set null,
  criado_em timestamptz not null default now()
);
create index convite_escritorio_idx on public.convite (escritorio_id);
create index convite_email_idx on public.convite (email);

create table public.cliente (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null references public.escritorio (id) on delete cascade,
  cnpj text not null check (privado.cnpj_valido(cnpj)),
  razao_social text not null check (length(btrim(razao_social)) between 1 and 200),
  nome_fantasia text check (length(nome_fantasia) <= 200),
  regime public.regime_cliente,
  uf char(2) check (uf ~ '^[A-Z]{2}$'),
  municipio_ibge char(7) check (municipio_ibge ~ '^[0-9]{7}$'),
  situacao_cadastral text check (length(situacao_cadastral) <= 100),
  situacao public.situacao_cliente not null default 'ativo',
  responsavel_id uuid,
  origem public.origem_cliente not null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (escritorio_id, cnpj),
  -- necessário para o contato provar que é do mesmo escritório do cliente
  unique (escritorio_id, id),
  -- o responsável é da mesma equipe; sair da equipe só limpa o campo
  foreign key (escritorio_id, responsavel_id)
    references public.membro (escritorio_id, usuario_id) on delete set null (responsavel_id)
);
create index cliente_situacao_idx on public.cliente (escritorio_id, situacao);
create index cliente_regime_idx on public.cliente (escritorio_id, regime);
create index cliente_responsavel_idx on public.cliente (escritorio_id, responsavel_id);

create table public.contato_cliente (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null references public.escritorio (id) on delete cascade,
  cliente_id uuid not null,
  nome text not null check (length(btrim(nome)) between 1 and 200),
  cargo text check (length(cargo) <= 200),
  telefone text check (telefone ~ '^\+[1-9][0-9]{7,14}$'),
  email extensions.citext check (length(email) <= 254),
  canal_preferido public.canal_contato,
  recebe_avisos boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  foreign key (escritorio_id, cliente_id)
    references public.cliente (escritorio_id, id) on delete cascade
);
create index contato_cliente_idx on public.contato_cliente (escritorio_id, cliente_id);

create table public.aceite_termos (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null references public.escritorio (id) on delete cascade,
  usuario_id uuid not null references auth.users (id) on delete cascade,
  documento text not null check (documento in ('termos', 'privacidade', 'dpa')),
  versao text not null check (length(versao) between 1 and 50),
  aceito_em timestamptz not null default now()
);
create index aceite_termos_escritorio_idx on public.aceite_termos (escritorio_id);

create table public.evento_auditoria (
  id bigint generated always as identity primary key,
  escritorio_id uuid not null references public.escritorio (id) on delete cascade,
  usuario_id uuid,
  acao text not null,
  alvo_tipo text not null,
  alvo_id uuid,
  detalhes jsonb not null default '{}',
  criado_em timestamptz not null default now()
);
create index evento_auditoria_escritorio_idx on public.evento_auditoria (escritorio_id, criado_em desc);

-- Global, sem política: só o servidor (service_role) lê e grava.
create table public.cache_cnpj (
  cnpj text primary key check (privado.cnpj_valido(cnpj)),
  dados jsonb not null,
  fonte text not null,
  consultado_em timestamptz not null default now()
);

create trigger escritorio_atualizado before update on public.escritorio
  for each row execute function privado.carimbar_atualizacao();
create trigger cliente_atualizado before update on public.cliente
  for each row execute function privado.carimbar_atualizacao();
create trigger contato_cliente_atualizado before update on public.contato_cliente
  for each row execute function privado.carimbar_atualizacao();
