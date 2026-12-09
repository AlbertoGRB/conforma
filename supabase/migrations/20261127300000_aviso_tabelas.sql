-- Spec 006 · Aviso ao cliente: tabelas `aviso` e `aviso_item`, com RLS fechada e GRANT por coluna.
-- Ninguém escreve direto: a pessoa grava pelo `criar_aviso` e o worker pelas funções dele.
-- A fila `avisos` e a lista `privado.fila_conhecida` já vêm da base do piloto (20261127000000).

create type public.situacao_aviso as enum ('pedido', 'enfileirado', 'falhou');

create table public.aviso (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null references public.escritorio (id) on delete cascade,
  cliente_id uuid not null,
  -- nulo se o contato foi apagado depois do pedido
  contato_id uuid references public.contato_cliente (id) on delete set null,
  canal_pedido public.canal_mensagem not null,
  assunto text not null check (length(btrim(assunto)) between 1 and 150),
  -- transitório: vale só até virar mensagem (ou falhar); depois disso o texto mora em `mensagem`
  texto text check (length(texto) <= 3000),
  origem_texto text not null check (origem_texto in ('ia', 'reserva')),
  editado boolean not null,
  modelo text check (length(modelo) <= 100),
  motivo_reserva text check (length(motivo_reserva) <= 100),
  id_requisicao text not null check (length(id_requisicao) between 1 and 100),
  situacao public.situacao_aviso not null default 'pedido',
  -- código curto, nunca texto livre
  motivo_falha text check (motivo_falha ~ '^[a-z_]{1,60}$'),
  mensagem_id uuid references public.mensagem (id) on delete set null,
  criado_por uuid references auth.users (id) on delete set null,
  criado_em timestamptz not null default now(),
  enfileirado_em timestamptz,
  unique (escritorio_id, id_requisicao),
  foreign key (escritorio_id, cliente_id) references public.cliente (escritorio_id, id) on delete cascade
);
create index aviso_cliente_idx on public.aviso (escritorio_id, cliente_id, criado_em desc);
create index aviso_pendente_idx on public.aviso (criado_em) where situacao = 'pedido';
create index aviso_mensagem_idx on public.aviso (mensagem_id) where mensagem_id is not null;

create table public.aviso_item (
  aviso_id uuid not null references public.aviso (id) on delete cascade,
  causa_id uuid not null references public.causa (id) on delete cascade,
  escritorio_id uuid not null references public.escritorio (id) on delete cascade,
  codigo text not null,
  notas_total integer not null check (notas_total >= 0),
  -- nulo = todas as notas abertas da causa até `aviso.criado_em`
  nota_ids uuid[] check (nota_ids is null or cardinality(nota_ids) between 1 and 200),
  primary key (aviso_id, causa_id)
);
create index aviso_item_causa_idx on public.aviso_item (escritorio_id, causa_id);

alter table public.aviso enable row level security;
alter table public.aviso_item enable row level security;

revoke all on public.aviso, public.aviso_item from anon, authenticated;

-- Só dono e analista leem o histórico; `leitura` não (decisão 12).
create policy aviso_select on public.aviso for select to authenticated
  using (privado.tem_papel(escritorio_id, array['dono', 'analista']::public.papel[]));
create policy aviso_item_select on public.aviso_item for select to authenticated
  using (privado.tem_papel(escritorio_id, array['dono', 'analista']::public.papel[]));

-- `texto` fica de fora: o texto enviado sai pela função de detalhe, lendo a `mensagem`.
grant select (id, escritorio_id, cliente_id, contato_id, canal_pedido, assunto, origem_texto, editado, modelo,
  motivo_reserva, id_requisicao, situacao, motivo_falha, mensagem_id, criado_por, criado_em, enfileirado_em)
  on public.aviso to authenticated;
grant select (aviso_id, causa_id, escritorio_id, codigo, notas_total, nota_ids)
  on public.aviso_item to authenticated;
