-- Spec 007 · Relatório do cliente: a tabela, com RLS fechada e GRANT por coluna (passo 1, sem lógica).
-- Quem grava é o servidor, só pelas funções do passo 3. A pessoa lê sem a coluna `dados` (o retrato),
-- que sai pela função `detalhe_do_relatorio`. A fila `relatorios` já vem na base do piloto.

create type public.situacao_relatorio as enum ('rascunho', 'na_fila', 'gerando', 'pronto', 'falhou');

create table public.relatorio (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null references public.escritorio (id) on delete cascade,
  cliente_id uuid not null,
  competencia date not null,
  linguagem text not null check (linguagem in ('dono', 'fiscal')),
  secoes text[] not null
    check (secoes <@ array['resumo', 'valor_em_jogo', 'pendencias', 'anexo_de_notas'] and 'resumo' = any (secoes)),
  situacao public.situacao_relatorio not null default 'rascunho',
  motivo_falha text check (motivo_falha in
    ('conta_sem_acesso', 'erro_ao_montar', 'pdf_grande_demais', 'armazenamento', 'tempo_esgotado')),
  dados jsonb not null check (jsonb_typeof(dados) = 'object' and pg_column_size(dados) <= 262144),
  recado text check (char_length(recado) <= 1200),
  recado_origem text check (recado_origem in ('ia', 'reserva', 'editado')),
  versao_regras text not null,
  versao_modelo integer not null,
  arquivo_caminho text,
  tamanho_bytes integer check (tamanho_bytes >= 0),
  paginas integer check (paginas >= 0),
  duracao_ms integer check (duracao_ms >= 0),
  criado_por uuid not null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  iniciado_em timestamptz,
  gerado_em timestamptz,
  apagado_em timestamptz,
  foreign key (escritorio_id, cliente_id) references public.cliente (escritorio_id, id) on delete cascade
);

-- Um rascunho ou geração por cliente, competência e linguagem.
create unique index relatorio_em_aberto_unico
  on public.relatorio (escritorio_id, cliente_id, competencia, linguagem)
  where situacao in ('rascunho', 'na_fila', 'gerando');
create index relatorio_lista_idx on public.relatorio (escritorio_id, criado_em desc);

alter table public.relatorio enable row level security;
revoke all on public.relatorio from anon, authenticated;

-- Só dono e analista leem (`leitura` não vê relatório); nenhuma política de escrita.
create policy relatorio_select on public.relatorio for select to authenticated
  using (privado.tem_papel(escritorio_id, array['dono', 'analista']::public.papel[]));

grant select (id, escritorio_id, cliente_id, competencia, linguagem, secoes, situacao, motivo_falha,
  recado, recado_origem, versao_regras, versao_modelo, arquivo_caminho, tamanho_bytes, paginas,
  duracao_ms, criado_por, criado_em, atualizado_em, iniciado_em, gerado_em, apagado_em)
  on public.relatorio to authenticated;
