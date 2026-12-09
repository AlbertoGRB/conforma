-- Spec 004 · Análise de notas: só as tabelas, com RLS fechada e GRANT por coluna (passo 0, sem lógica).
-- As funções, o gatilho de cancelamento e a constraint `nota_escritorio_id_unico` são da frente 004.
-- Por isso `nota_id` aponta para `nota (id)`; a frente 004 troca por chave composta com a constraint.
-- Quem grava é o servidor (service_role, pelas funções da frente 004); a pessoa só lê.

create type public.severidade_pendencia   as enum ('bloqueia', 'corrigir', 'revisar');
create type public.situacao_pendencia     as enum ('aberta', 'corrigida', 'ignorada', 'obsoleta');
create type public.motivo_ignorar         as enum ('nao_se_aplica', 'risco_aceito', 'erro_do_conforma', 'outro');
create type public.resultado_analise      as enum ('conforme', 'com_pendencia', 'nao_apurado', 'fora_da_reforma');
create type public.tipo_nota_faltando     as enum ('numeracao', 'cliente_sem_nota');
create type public.situacao_nota_faltando as enum ('aberta', 'chegou', 'ignorada');
create type public.motivo_nota_faltando   as enum ('inutilizada', 'nao_emitida', 'outro');

/* ---------- Tabelas ---------- */

create table public.analise (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null references public.escritorio (id) on delete cascade,
  cliente_id uuid not null,
  nota_id uuid not null references public.nota (id) on delete cascade,
  resultado public.resultado_analise not null,
  simulado boolean not null default false,
  versao_regras text not null,
  versao_motor jsonb not null,
  versao_motor_chave text not null,
  versao_leitor text not null,
  entrada_hash text not null check (entrada_hash ~ '^[0-9a-f]{64}$'),
  conferencias jsonb not null,
  itens jsonb not null,
  nao_apurado jsonb not null default '[]',
  duracao_ms integer,
  criada_em timestamptz not null default now(),
  unique (nota_id, versao_regras, versao_motor_chave, entrada_hash),
  foreign key (escritorio_id, cliente_id) references public.cliente (escritorio_id, id) on delete cascade
);
create index analise_nota_idx on public.analise (escritorio_id, nota_id, criada_em desc);

create table public.analise_atual (
  nota_id uuid primary key references public.nota (id) on delete cascade,
  escritorio_id uuid not null references public.escritorio (id) on delete cascade,
  cliente_id uuid not null,
  competencia date not null,
  analise_id uuid not null references public.analise (id) on delete cascade,
  resultado public.resultado_analise not null,
  primeira_conclusiva public.resultado_analise
    check (primeira_conclusiva in ('conforme', 'com_pendencia')),
  simulado boolean not null default false,
  pendencias_abertas integer not null default 0,
  pior_severidade public.severidade_pendencia,
  atualizada_em timestamptz not null default now(),
  foreign key (escritorio_id, cliente_id) references public.cliente (escritorio_id, id) on delete cascade
);
create index analise_atual_cliente_idx on public.analise_atual (escritorio_id, cliente_id, competencia);

create table public.causa (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null references public.escritorio (id) on delete cascade,
  cliente_id uuid not null,
  codigo text not null,
  chave text not null check (char_length(chave) <= 200 and chave ~ '^[A-Za-z0-9/.,_:>-]*$'),
  simulado boolean not null default false,
  severidade public.severidade_pendencia not null,
  situacao public.situacao_pendencia not null default 'aberta',
  motivo_ignorar public.motivo_ignorar,
  baixada_em timestamptz,
  baixada_por uuid references auth.users (id) on delete set null,
  pendencias_abertas integer not null default 0,
  pendencias_total integer not null default 0,
  notas_abertas integer not null default 0,
  primeira_emissao date,
  ultima_emissao date,
  criada_em timestamptz not null default now(),
  atualizada_em timestamptz not null default now(),
  unique (escritorio_id, cliente_id, codigo, chave, simulado),
  foreign key (escritorio_id, cliente_id) references public.cliente (escritorio_id, id) on delete cascade
);
create index causa_cliente_idx on public.causa (escritorio_id, cliente_id, situacao);

create table public.pendencia (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null references public.escritorio (id) on delete cascade,
  cliente_id uuid not null,
  nota_id uuid not null references public.nota (id) on delete cascade,
  causa_id uuid not null references public.causa (id) on delete cascade,
  analise_id uuid not null references public.analise (id) on delete cascade,
  primeira_analise_id uuid not null references public.analise (id) on delete cascade,
  codigo text not null,
  severidade public.severidade_pendencia not null,
  item integer not null default 0,
  campo text not null default '',
  situacao public.situacao_pendencia not null default 'aberta',
  motivo_ignorar public.motivo_ignorar,
  simulado boolean not null default false,
  declarado text,
  motor text,
  unidade text check (unidade in ('reais', 'percentual')),
  impacto_centavos bigint,
  impacto_2027_centavos bigint,
  dados jsonb not null default '{}'
    check (jsonb_typeof(dados) = 'object' and pg_column_size(dados) <= 4096),
  detectada_em timestamptz not null default now(),
  baixada_em timestamptz,
  baixada_por uuid references auth.users (id) on delete set null,
  atualizada_em timestamptz not null default now(),
  unique (nota_id, codigo, item, campo),
  foreign key (escritorio_id, cliente_id) references public.cliente (escritorio_id, id) on delete cascade
);
create index pendencia_causa_idx on public.pendencia (causa_id, situacao);
create index pendencia_cliente_idx on public.pendencia (escritorio_id, cliente_id, situacao);

create table public.nota_faltando (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null references public.escritorio (id) on delete cascade,
  cliente_id uuid not null,
  tipo public.tipo_nota_faltando not null,
  modelo public.modelo_nota,
  serie text not null default '',
  competencia date,
  numero_de bigint,
  numero_ate bigint,
  situacao public.situacao_nota_faltando not null default 'aberta',
  motivo public.motivo_nota_faltando,
  baixada_por uuid references auth.users (id) on delete set null,
  criada_em timestamptz not null default now(),
  atualizada_em timestamptz not null default now(),
  foreign key (escritorio_id, cliente_id) references public.cliente (escritorio_id, id) on delete cascade
);
create unique index nota_faltando_numeracao_unico
  on public.nota_faltando (cliente_id, modelo, serie, numero_de) where tipo = 'numeracao';
create unique index nota_faltando_cliente_sem_nota_unico
  on public.nota_faltando (cliente_id, competencia) where tipo = 'cliente_sem_nota';
create index nota_faltando_escritorio_idx on public.nota_faltando (escritorio_id, situacao);

create table public.config_simples_cliente (
  cliente_id uuid primary key,
  escritorio_id uuid not null references public.escritorio (id) on delete cascade,
  c_ativ_sn text check (c_ativ_sn ~ '^[0-9]{2}$'),
  atualizada_por uuid references auth.users (id) on delete set null,
  atualizada_em timestamptz not null default now(),
  foreign key (escritorio_id, cliente_id) references public.cliente (escritorio_id, id) on delete cascade
);

create table public.aliquota_simples_cliente (
  cliente_id uuid not null,
  competencia date not null,
  escritorio_id uuid not null references public.escritorio (id) on delete cascade,
  p_ibs numeric(10, 6) not null,
  p_cbs numeric(10, 6) not null,
  atualizada_por uuid references auth.users (id) on delete set null,
  atualizada_em timestamptz not null default now(),
  primary key (cliente_id, competencia),
  foreign key (escritorio_id, cliente_id) references public.cliente (escritorio_id, id) on delete cascade
);

-- Global, só leitura: a linha vigente de 2027 em diante, por UF e município.
create table public.aliquota_referencia (
  id uuid primary key default gen_random_uuid(),
  vigencia_inicio date not null,
  vigencia_fim date,
  uf char(2),
  municipio_ibge char(7),
  cbs numeric(8, 4) not null,
  ibs_estadual numeric(8, 4) not null,
  ibs_municipal numeric(8, 4) not null,
  fonte text not null,
  cadastrada_em timestamptz not null default now()
);

create table privado.numeracao_pendente (
  cliente_id uuid not null references public.cliente (id) on delete cascade,
  modelo public.modelo_nota not null,
  serie text not null,
  primary key (cliente_id, modelo, serie)
);
revoke all on privado.numeracao_pendente from public, anon, authenticated;

/* ---------- RLS e GRANT por coluna ---------- */

alter table public.analise enable row level security;
alter table public.analise_atual enable row level security;
alter table public.causa enable row level security;
alter table public.pendencia enable row level security;
alter table public.nota_faltando enable row level security;
alter table public.config_simples_cliente enable row level security;
alter table public.aliquota_simples_cliente enable row level security;
alter table public.aliquota_referencia enable row level security;

revoke all on public.analise, public.analise_atual, public.causa, public.pendencia, public.nota_faltando,
  public.config_simples_cliente, public.aliquota_simples_cliente, public.aliquota_referencia
  from anon, authenticated;

-- A análise é só de inclusão: nem o service_role atualiza ou apaga (o cascata do dono da tabela segue valendo).
revoke update, delete, truncate on public.analise from service_role;
-- A tabela de referência é só leitura para o servidor também; quem cadastra é a migração.
revoke insert, update, delete, truncate on public.aliquota_referencia from service_role;

create policy analise_select on public.analise for select to authenticated
  using (escritorio_id in (select privado.escritorios_do_usuario()));
create policy analise_atual_select on public.analise_atual for select to authenticated
  using (escritorio_id in (select privado.escritorios_do_usuario()));
create policy causa_select on public.causa for select to authenticated
  using (escritorio_id in (select privado.escritorios_do_usuario()));
create policy pendencia_select on public.pendencia for select to authenticated
  using (escritorio_id in (select privado.escritorios_do_usuario()));
create policy nota_faltando_select on public.nota_faltando for select to authenticated
  using (escritorio_id in (select privado.escritorios_do_usuario()));
create policy config_simples_cliente_select on public.config_simples_cliente for select to authenticated
  using (escritorio_id in (select privado.escritorios_do_usuario()));
create policy aliquota_simples_cliente_select on public.aliquota_simples_cliente for select to authenticated
  using (escritorio_id in (select privado.escritorios_do_usuario()));
create policy aliquota_referencia_select on public.aliquota_referencia for select to authenticated
  using (true);

-- `analise.itens` (com a memória de cálculo) fica de fora: sai pela função de detalhe.
grant select (id, escritorio_id, cliente_id, nota_id, resultado, simulado, versao_regras, versao_motor,
  versao_motor_chave, versao_leitor, entrada_hash, conferencias, nao_apurado, duracao_ms, criada_em)
  on public.analise to authenticated;
grant select (nota_id, escritorio_id, cliente_id, competencia, analise_id, resultado, primeira_conclusiva,
  simulado, pendencias_abertas, pior_severidade, atualizada_em)
  on public.analise_atual to authenticated;
grant select (id, escritorio_id, cliente_id, codigo, chave, simulado, severidade, situacao, motivo_ignorar,
  baixada_em, baixada_por, pendencias_abertas, pendencias_total, notas_abertas, primeira_emissao,
  ultima_emissao, criada_em, atualizada_em)
  on public.causa to authenticated;
grant select (id, escritorio_id, cliente_id, nota_id, causa_id, analise_id, primeira_analise_id, codigo,
  severidade, item, campo, situacao, motivo_ignorar, simulado, declarado, motor, unidade, impacto_centavos,
  impacto_2027_centavos, dados, detectada_em, baixada_em, baixada_por, atualizada_em)
  on public.pendencia to authenticated;
grant select (id, escritorio_id, cliente_id, tipo, modelo, serie, competencia, numero_de, numero_ate,
  situacao, motivo, baixada_por, criada_em, atualizada_em)
  on public.nota_faltando to authenticated;
grant select (cliente_id, escritorio_id, c_ativ_sn, atualizada_por, atualizada_em)
  on public.config_simples_cliente to authenticated;
grant select (cliente_id, competencia, escritorio_id, p_ibs, p_cbs, atualizada_por, atualizada_em)
  on public.aliquota_simples_cliente to authenticated;
grant select (id, vigencia_inicio, vigencia_fim, uf, municipio_ibge, cbs, ibs_estadual, ibs_municipal, fonte,
  cadastrada_em)
  on public.aliquota_referencia to authenticated;
