-- Onda 2: tipos e tabelas congelados nas specs 003, 008, 016 e 017.
-- Aqui ficam só a forma e a leitura pelo escritório. GRANT, escrita, funções e cron ficam nas
-- migrações de cada spec (*_entrada_notas.sql, *_planos.sql, *_whatsapp.sql, *_ia.sql).
-- Desvio consciente das specs: token_hash e destino_hash são texto (SHA-256 em hex minúsculo),
-- a mesma convenção do convite da 001, e não bytea.

/* ---------- 003 · Entrada de notas ---------- */

create type public.origem_lote       as enum ('upload', 'email', 'link');
create type public.situacao_lote     as enum ('aguardando_envio', 'na_fila', 'lendo', 'concluido', 'falhou');
create type public.modelo_nota       as enum ('nfe', 'nfce', 'nfse');
create type public.situacao_nota     as enum ('lida', 'cancelada', 'fora_da_reforma', 'recebida');
create type public.assinatura_nota   as enum ('valida', 'invalida', 'ausente');
create type public.motivo_quarentena as enum ('assinatura_invalida', 'assinatura_ausente', 'cnpj_fora_da_carteira',
                                              'cnpj_de_outro_cliente', 'nao_e_nota', 'fora_do_leiaute', 'arquivo_grande');

create table public.config_entrada (
  escritorio_id uuid primary key references public.escritorio (id) on delete cascade,
  apelido text not null unique check (apelido ~ '^[a-z0-9][a-z0-9-]{2,62}$'),
  email_ligado boolean not null default true,
  retencao_dias integer not null default 90 check (retencao_dias in (30, 60, 90)),
  dia_pedido integer not null default 3 check (dia_pedido between 1 and 28),
  pedido_ligado boolean not null default false,
  atualizado_em timestamptz not null default now()
);

create table public.link_envio (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null references public.escritorio (id) on delete cascade,
  cliente_id uuid not null references public.cliente (id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  expira_em timestamptz not null,
  revogado_em timestamptz,
  criado_por uuid references auth.users (id) on delete set null,
  criado_em timestamptz not null default now()
);
create index link_envio_cliente_idx on public.link_envio (escritorio_id, cliente_id);

create table public.lote (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null references public.escritorio (id) on delete cascade,
  origem public.origem_lote not null,
  situacao public.situacao_lote not null default 'aguardando_envio',
  criado_por uuid references auth.users (id) on delete set null,
  link_envio_id uuid references public.link_envio (id) on delete set null,
  recebidos integer not null default 0,
  lidas integer not null default 0,
  duplicadas integer not null default 0,
  quarentena integer not null default 0,
  clientes_novos integer not null default 0,
  recebidas integer not null default 0,
  erro text,
  criado_em timestamptz not null default now(),
  concluido_em timestamptz
);
create index lote_escritorio_idx on public.lote (escritorio_id, criado_em desc);

create table public.nota (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null references public.escritorio (id) on delete cascade,
  cliente_id uuid not null references public.cliente (id) on delete cascade,
  lote_id uuid references public.lote (id) on delete set null,
  chave text not null,
  modelo public.modelo_nota not null,
  numero text not null,
  serie text,
  emitida_em timestamptz not null,
  competencia date not null,
  situacao public.situacao_nota not null,
  assinatura public.assinatura_nota not null,
  valor_total numeric(15, 2) not null,
  caminho_xml text,
  xml_apagado_em timestamptz,
  lida jsonb not null,
  versao_leitor text not null,
  criado_em timestamptz not null default now(),
  unique (escritorio_id, chave)
);
create index nota_cliente_competencia_idx on public.nota (escritorio_id, cliente_id, competencia);

create table public.quarentena (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null references public.escritorio (id) on delete cascade,
  lote_id uuid references public.lote (id) on delete set null,
  origem public.origem_lote not null,
  motivo public.motivo_quarentena not null,
  nome_arquivo text not null,
  chave text,
  cnpj_emitente text,
  caminho text not null,
  recebido_em timestamptz not null default now(),
  resolvido_em timestamptz,
  resolvido_por uuid references auth.users (id) on delete set null,
  resolucao text check (resolucao in ('liberada', 'descartada'))
);
create index quarentena_aberta_idx on public.quarentena (escritorio_id, recebido_em desc) where resolvido_em is null;

/* ---------- 008 · Planos e cobrança ---------- */

create type public.situacao_conta    as enum ('teste', 'ativa', 'atrasada', 'suspensa', 'cancelada');
create type public.situacao_cobranca as enum ('pendente', 'paga', 'vencida', 'estornada', 'cancelada');

create table public.plano (
  codigo text primary key check (codigo in ('essencial', 'escritorio', 'carteira')),
  nome text not null,
  limite_cnpjs integer not null check (limite_cnpjs > 0),
  limite_pessoas integer check (limite_pessoas > 0),
  preco_centavos integer check (preco_centavos > 0),
  recursos text[] not null default '{}',
  ordem integer not null,
  ativo boolean not null default true
);

-- Preço fica nulo até as entrevistas: sem preço, a tela mostra "preço em definição".
insert into public.plano (codigo, nome, limite_cnpjs, limite_pessoas, preco_centavos, recursos, ordem) values
  ('essencial', 'Essencial', 20, 2, null,
    array['conferencia', 'pendencias', 'relatorio_com_marca'], 1),
  ('escritorio', 'Escritório', 60, 6, null,
    array['conferencia', 'pendencias', 'relatorio_com_marca', 'previa_2027', 'responsavel_por_cliente'], 2),
  ('carteira', 'Carteira', 150, null, null,
    array['conferencia', 'pendencias', 'relatorio_com_marca', 'previa_2027', 'responsavel_por_cliente',
          'captura_automatica', 'relatorio_em_lote'], 3);

create table public.assinatura (
  escritorio_id uuid primary key references public.escritorio (id) on delete cascade,
  plano text not null references public.plano (codigo),
  situacao public.situacao_conta not null default 'teste',
  teste_ate timestamptz not null,
  plano_proximo text references public.plano (codigo),
  asaas_cliente_id text unique,
  asaas_assinatura_id text unique,
  proximo_vencimento date,
  cancelada_em timestamptz,
  apagar_em timestamptz,
  atualizada_em timestamptz not null default now()
);

create table public.cobranca (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null references public.escritorio (id) on delete cascade,
  asaas_id text not null unique,
  valor_centavos integer not null check (valor_centavos >= 0),
  vencimento date not null,
  situacao public.situacao_cobranca not null,
  forma text,
  link_fatura text not null,
  paga_em timestamptz
);
create index cobranca_escritorio_idx on public.cobranca (escritorio_id, vencimento desc);

create table public.evento_asaas (
  id text primary key,
  tipo text not null,
  recebido_em timestamptz not null default now(),
  processado_em timestamptz,
  erro text
);

/* ---------- 016 · WhatsApp de avisos ---------- */

create type public.situacao_whatsapp as enum ('desconectado', 'aguardando_qr', 'conectado', 'caiu');
create type public.canal_mensagem    as enum ('whatsapp', 'email');
create type public.tipo_mensagem     as enum ('aviso_cliente', 'resumo_manha', 'pedido_notas', 'alerta', 'teste');
create type public.situacao_mensagem as enum ('na_fila', 'enviada', 'entregue', 'lida', 'falhou', 'caiu_para_email', 'descartada');

create table public.whatsapp_escritorio (
  escritorio_id uuid primary key references public.escritorio (id) on delete cascade,
  instancia text not null unique,
  situacao public.situacao_whatsapp not null default 'desconectado',
  numero_mascarado text,
  segredo_id uuid, -- id do segredo no Vault
  confirmou_dedicado_em timestamptz,
  teto_diario integer not null default 150 check (teto_diario between 1 and 150),
  janela_inicio time not null default '08:00',
  janela_fim time not null default '20:00',
  resposta_automatica text not null check (length(resposta_automatica) between 1 and 1000),
  canal_atendimento text check (length(canal_atendimento) <= 300),
  caiu_em timestamptz,
  alertado_em timestamptz,
  atualizado_em timestamptz not null default now(),
  check (janela_inicio < janela_fim)
);

create table public.mensagem (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null references public.escritorio (id) on delete cascade,
  tipo public.tipo_mensagem not null,
  canal public.canal_mensagem,
  contato_id uuid references public.contato_cliente (id) on delete set null,
  membro_usuario_id uuid references auth.users (id) on delete set null,
  destino_mascarado text not null,
  destino_hash text not null check (destino_hash ~ '^[0-9a-f]{64}$'),
  chave_deduplicacao text not null,
  assunto text,
  texto text,
  situacao public.situacao_mensagem not null default 'na_fila',
  erro text,
  agendada_para timestamptz not null default now(),
  criada_em timestamptz not null default now(),
  enviada_em timestamptz,
  texto_apagado_em timestamptz
);
create index mensagem_historico_idx on public.mensagem (escritorio_id, criada_em desc);
create index mensagem_deduplicacao_idx on public.mensagem (escritorio_id, destino_hash, chave_deduplicacao, criada_em desc);

/* ---------- 017 · IA redatora ---------- */

create table public.config_ia (
  escritorio_id uuid primary key references public.escritorio (id) on delete cascade,
  ligada boolean not null default true,
  tom text not null default 'proximo' check (tom in ('formal', 'proximo')),
  atualizada_em timestamptz not null default now()
);

create table public.uso_ia (
  escritorio_id uuid not null references public.escritorio (id) on delete cascade,
  mes date not null check (extract(day from mes) = 1),
  chamadas integer not null default 0,
  reservas integer not null default 0,
  tokens_entrada bigint not null default 0,
  tokens_saida bigint not null default 0,
  primary key (escritorio_id, mes)
);

/* ---------- RLS: tudo fechado; aqui só a leitura de quem é do escritório ---------- */

alter table public.config_entrada enable row level security;
alter table public.link_envio enable row level security;
alter table public.lote enable row level security;
alter table public.nota enable row level security;
alter table public.quarentena enable row level security;
alter table public.plano enable row level security;
alter table public.assinatura enable row level security;
alter table public.cobranca enable row level security;
alter table public.evento_asaas enable row level security;
alter table public.whatsapp_escritorio enable row level security;
alter table public.mensagem enable row level security;
alter table public.config_ia enable row level security;
alter table public.uso_ia enable row level security;

revoke all on public.config_entrada, public.link_envio, public.lote, public.nota, public.quarentena,
  public.plano, public.assinatura, public.cobranca, public.evento_asaas, public.whatsapp_escritorio,
  public.mensagem, public.config_ia, public.uso_ia from anon, authenticated;

-- Sem GRANT, a política não abre nada: cada spec dá o GRANT por coluna na própria migração.
create policy config_entrada_select on public.config_entrada for select to authenticated
  using (escritorio_id in (select privado.escritorios_do_usuario()));
create policy link_envio_select on public.link_envio for select to authenticated
  using (privado.tem_papel(escritorio_id, array['dono', 'analista']::public.papel[]));
create policy lote_select on public.lote for select to authenticated
  using (escritorio_id in (select privado.escritorios_do_usuario()));
create policy nota_select on public.nota for select to authenticated
  using (escritorio_id in (select privado.escritorios_do_usuario()));
create policy quarentena_select on public.quarentena for select to authenticated
  using (privado.tem_papel(escritorio_id, array['dono', 'analista']::public.papel[]));
create policy plano_select on public.plano for select to authenticated
  using (ativo);
create policy assinatura_select on public.assinatura for select to authenticated
  using (escritorio_id in (select privado.escritorios_do_usuario()));
create policy cobranca_select on public.cobranca for select to authenticated
  using (privado.tem_papel(escritorio_id, array['dono']::public.papel[]));
-- evento_asaas é só do servidor (webhook e worker, com service_role): a política fecha de propósito.
create policy evento_asaas_ninguem on public.evento_asaas for select to authenticated
  using (false);
create policy whatsapp_escritorio_select on public.whatsapp_escritorio for select to authenticated
  using (escritorio_id in (select privado.escritorios_do_usuario()));
create policy mensagem_select on public.mensagem for select to authenticated
  using (privado.tem_papel(escritorio_id, array['dono', 'analista']::public.papel[]));
create policy config_ia_select on public.config_ia for select to authenticated
  using (escritorio_id in (select privado.escritorios_do_usuario()));
create policy uso_ia_select on public.uso_ia for select to authenticated
  using (escritorio_id in (select privado.escritorios_do_usuario()));
