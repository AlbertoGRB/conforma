-- Spec 009 · Ferramentas grátis: as tabelas de classificação copiadas do motor do regime regular,
-- a troca inteira por versão e a busca pública. `anon` não lê nem escreve nas tabelas: só executa a
-- função de busca. Só o worker (`service_role`) troca o conteúdo, e só pela função de troca.

/* ---------- Texto sem acento, igual dos dois lados (busca e coluna) ---------- */

create function privado.sem_acento(texto text)
returns text
language sql
immutable
set search_path = ''
as $$
  select translate(lower(texto), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn');
$$;

-- As colunas de busca são geradas por ela, e quem grava (service_role) calcula a coluna.
revoke all on function privado.sem_acento(text) from public, anon, authenticated;
grant execute on function privado.sem_acento(text) to service_role;

/* ---------- Tabelas ---------- */

-- Uma linha só: a versão do motor de onde vieram as tabelas de agora.
create table public.classificacao_versao (
  id boolean primary key default true check (id),
  chave text not null,
  versao_app text not null,
  versao_db text not null,
  data_versao_db text not null,
  descricao_versao_db text not null default '',
  data_referencia date not null,
  copiada_em timestamptz not null default now()
);

create table public.classificacao_tributaria (
  codigo text primary key check (codigo ~ '^[0-9]{6}$'),
  cst text not null check (cst ~ '^[0-9]{3}$'),
  cst_descricao text not null default '',
  descricao text not null,
  tipo_aliquota text not null default '',
  nomenclatura text not null default '',
  tratamento text not null default '',
  reducao_cbs numeric not null default 0,
  reducao_ibs_uf numeric not null default 0,
  reducao_ibs_mun numeric not null default 0,
  documentos text[] not null default '{}',
  atualizada_em date,
  fundamentacao jsonb not null default '[]'::jsonb,
  -- Vale para qualquer NBS: o motor só restringe por vínculo as poucas que têm anexo de NBS.
  todas_nbs boolean not null default false,
  busca text generated always as (
    privado.sem_acento(codigo || ' ' || descricao || ' ' || tratamento || ' ' || cst_descricao || ' ' || tipo_aliquota)
  ) stored
);

create table public.classificacao_ncm (
  ncm text primary key check (ncm ~ '^[0-9]{8}$'),
  descricao text not null,
  busca text generated always as (privado.sem_acento(ncm || ' ' || descricao)) stored
);

create table public.classificacao_nbs (
  nbs text primary key check (nbs ~ '^[0-9]{9}$'),
  descricao text not null,
  busca text generated always as (privado.sem_acento(nbs || ' ' || descricao)) stored
);

create table public.classificacao_nbs_vinculo (
  classificacao text not null references public.classificacao_tributaria (codigo) on delete cascade,
  nbs text not null references public.classificacao_nbs (nbs) on delete cascade,
  primary key (classificacao, nbs)
);

create index classificacao_nbs_vinculo_nbs on public.classificacao_nbs_vinculo (nbs);

-- RLS negando por padrão e nenhum GRANT para anon nem authenticated.
alter table public.classificacao_versao enable row level security;
alter table public.classificacao_tributaria enable row level security;
alter table public.classificacao_ncm enable row level security;
alter table public.classificacao_nbs enable row level security;
alter table public.classificacao_nbs_vinculo enable row level security;

revoke all on public.classificacao_versao, public.classificacao_tributaria, public.classificacao_ncm,
  public.classificacao_nbs, public.classificacao_nbs_vinculo from public, anon, authenticated;

/* ---------- Troca inteira, numa transação, só quando a versão muda ---------- */

-- Devolve true se trocou e false se a versão já estava gravada. Tabela vazia é recusada: o que
-- existe nunca é trocado por menos. Sem SECURITY DEFINER: quem chama precisa dos GRANTs das tabelas.
create function public.trocar_tabelas_do_motor(
  versao jsonb, classificacoes jsonb, ncms jsonb, nbs jsonb, vinculos jsonb
)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  gravada text;
begin
  if jsonb_typeof(classificacoes) is distinct from 'array' or jsonb_array_length(classificacoes) = 0
    or jsonb_typeof(ncms) is distinct from 'array' or jsonb_array_length(ncms) = 0
    or jsonb_typeof(nbs) is distinct from 'array' or jsonb_array_length(nbs) = 0
    or jsonb_typeof(vinculos) is distinct from 'array' then
    raise exception 'tabelas do motor vazias: nada foi trocado' using errcode = '22023';
  end if;

  -- Duas cópias ao mesmo tempo esperam uma pela outra; a segunda vê a versão da primeira.
  perform pg_advisory_xact_lock(hashtext('trocar_tabelas_do_motor'));

  select v.chave into gravada from public.classificacao_versao v;
  if gravada = versao ->> 'chave' then
    return false;
  end if;

  delete from public.classificacao_nbs_vinculo where true;
  delete from public.classificacao_tributaria where true;
  delete from public.classificacao_ncm where true;
  delete from public.classificacao_nbs where true;
  delete from public.classificacao_versao where true;

  insert into public.classificacao_tributaria (
    codigo, cst, cst_descricao, descricao, tipo_aliquota, nomenclatura, tratamento,
    reducao_cbs, reducao_ibs_uf, reducao_ibs_mun, documentos, atualizada_em, fundamentacao, todas_nbs
  )
  select c.codigo, c.cst, c."cstDescricao", c.descricao, c."tipoAliquota", c.nomenclatura, c.tratamento,
    c."reducaoCbs", c."reducaoIbsUf", c."reducaoIbsMun",
    array(select jsonb_array_elements_text(c.documentos)),
    c."atualizadaEm", c.fundamentacao, c."todasNbs"
  from jsonb_to_recordset(classificacoes) as c(
    codigo text, cst text, "cstDescricao" text, descricao text, "tipoAliquota" text,
    nomenclatura text, tratamento text, "reducaoCbs" numeric, "reducaoIbsUf" numeric,
    "reducaoIbsMun" numeric, documentos jsonb, "atualizadaEm" date, fundamentacao jsonb,
    "todasNbs" boolean
  );

  insert into public.classificacao_ncm (ncm, descricao)
  select n.ncm, n.descricao from jsonb_to_recordset(ncms) as n(ncm text, descricao text);

  insert into public.classificacao_nbs (nbs, descricao)
  select n.nbs, n.descricao from jsonb_to_recordset(nbs) as n(nbs text, descricao text);

  insert into public.classificacao_nbs_vinculo (classificacao, nbs)
  select x.classificacao, x.nbs from jsonb_to_recordset(vinculos) as x(classificacao text, nbs text);

  insert into public.classificacao_versao (
    chave, versao_app, versao_db, data_versao_db, descricao_versao_db, data_referencia
  )
  values (
    versao ->> 'chave', versao ->> 'versaoApp', versao ->> 'versaoDb', versao ->> 'dataVersaoDb',
    coalesce(versao ->> 'descricaoVersaoDb', ''), (versao ->> 'dataReferencia')::date
  );

  return true;
end;
$$;

revoke all on function public.trocar_tabelas_do_motor(jsonb, jsonb, jsonb, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.trocar_tabelas_do_motor(jsonb, jsonb, jsonb, jsonb, jsonb)
  to service_role;

/* ---------- Busca pública ---------- */

-- A única porta de leitura para quem não tem sessão. SECURITY DEFINER de propósito (as tabelas
-- não dão SELECT a anon), com search_path fixo; devolve só o que a página mostra e no máximo
-- 50 classificações, 20 NCM e 20 NBS, em no máximo 2 s e com no máximo 10 palavras de 40 caracteres
-- (80 no total). Informe `digitos` (código) ou `palavras` (texto).
create function public.buscar_classificacoes(digitos text default null, palavras text[] default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
-- anon chama direto, sem passar pelo limite por IP da rota: a própria função corta a consulta lenta
set statement_timeout = '2s'
as $$
declare
  classes jsonb;
  ncms jsonb;
  nbs jsonb;
  cortou boolean;
begin
  if (digitos is null) = (palavras is null) then
    raise exception 'informe digitos ou palavras' using errcode = '22023';
  end if;
  if digitos is not null and digitos !~ '^[0-9]{2,20}$' then
    raise exception 'digitos inválidos' using errcode = '22023';
  end if;
  if palavras is not null and (cardinality(palavras) not between 1 and 10) then
    raise exception 'palavras inválidas' using errcode = '22023';
  end if;
  if palavras is not null then
    if exists (select 1 from unnest(palavras) p where length(p) > 40)
      or length(array_to_string(palavras, ' ')) > 80 then
      raise exception 'palavras inválidas' using errcode = '22023';
    end if;
    palavras := array(select privado.sem_acento(p) from unnest(palavras) p where length(trim(p)) > 0);
    if cardinality(palavras) = 0 then
      raise exception 'palavras inválidas' using errcode = '22023';
    end if;
  end if;

  with achadas as (
    select c.*
    from public.classificacao_tributaria c
    where case
      when digitos is not null then
        c.codigo like digitos || '%'
        or c.cst like digitos || '%'
        -- o código completo da NBS (9 dígitos) mostra as classificações que se aplicam a ela
        or (length(digitos) = 9 and exists (
          select 1 from public.classificacao_nbs n
          where n.nbs = digitos
            and (c.todas_nbs or exists (
              select 1 from public.classificacao_nbs_vinculo v
              where v.classificacao = c.codigo and v.nbs = n.nbs
            ))
        ))
      else not exists (select 1 from unnest(palavras) p where position(p in c.busca) = 0)
    end
    order by (c.codigo = digitos) desc, c.codigo
    limit 51
  ),
  primeiras as (
    select * from achadas a order by (a.codigo = digitos) desc, a.codigo limit 50
  )
  select
    (select coalesce(jsonb_agg(jsonb_build_object(
      'codigo', p.codigo, 'cst', p.cst, 'cstDescricao', p.cst_descricao, 'descricao', p.descricao,
      'tipoAliquota', p.tipo_aliquota, 'nomenclatura', p.nomenclatura, 'tratamento', p.tratamento,
      'reducaoCbs', p.reducao_cbs, 'reducaoIbsUf', p.reducao_ibs_uf, 'reducaoIbsMun', p.reducao_ibs_mun,
      'documentos', to_jsonb(p.documentos), 'atualizadaEm', p.atualizada_em,
      'fundamentacao', p.fundamentacao, 'todasNbs', p.todas_nbs
    ) order by (p.codigo = digitos) desc, p.codigo), '[]'::jsonb) from primeiras p),
    (select count(*) > 50 from achadas)
  into classes, cortou;

  select coalesce(jsonb_agg(jsonb_build_object('ncm', n.ncm, 'descricao', n.descricao) order by n.ncm), '[]'::jsonb)
  into ncms
  from (
    select * from public.classificacao_ncm n
    where case
      when digitos is not null then n.ncm like digitos || '%'
      else not exists (select 1 from unnest(palavras) p where position(p in n.busca) = 0)
    end
    order by n.ncm
    limit 20
  ) n;

  select coalesce(jsonb_agg(jsonb_build_object('nbs', n.nbs, 'descricao', n.descricao) order by n.nbs), '[]'::jsonb)
  into nbs
  from (
    select * from public.classificacao_nbs n
    where case
      when digitos is not null then n.nbs like digitos || '%'
      else not exists (select 1 from unnest(palavras) p where position(p in n.busca) = 0)
    end
    order by n.nbs
    limit 20
  ) n;

  return jsonb_build_object(
    'versao', (
      select jsonb_build_object(
        'versaoApp', v.versao_app, 'versaoDb', v.versao_db, 'dataVersaoDb', v.data_versao_db,
        'dataReferencia', v.data_referencia, 'copiadaEm', v.copiada_em
      ) from public.classificacao_versao v
    ),
    'classificacoes', classes,
    'ncms', ncms,
    'nbs', nbs,
    'cortou', cortou
  );
end;
$$;

revoke all on function public.buscar_classificacoes(text, text[]) from public;
grant execute on function public.buscar_classificacoes(text, text[]) to anon, authenticated, service_role;
comment on function public.buscar_classificacoes(text, text[]) is 'rpc: busca pública nas tabelas de classificação, sem sessão (009)';

/* ---------- Rotina diária (UTC), na fila rotinas ---------- */

-- 04h de Brasília: o pg_cron só enfileira o nome; o worker copia as tabelas se a versão mudou.
select cron.schedule(
  'copiar-tabelas-do-motor', '0 7 * * *',
  $$select public.fila_enviar('rotinas', '{"rotina": "copiar_tabelas_do_motor"}'::jsonb)$$
);

-- Nasce desligada, como as outras: liga depois do primeiro deploy validado do worker.
select cron.alter_job(jobid, active := false) from cron.job where jobname = 'copiar-tabelas-do-motor';
