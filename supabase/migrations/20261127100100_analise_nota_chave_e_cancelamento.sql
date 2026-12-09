-- Spec 004 · A chave composta da nota e o gatilho de cancelamento.
-- A constraint `nota_escritorio_id_unico` é da 004 e fica sobre a tabela `nota` da 003.
-- Com ela, as tabelas da análise provam que nota e escritório combinam (a base usou `nota (id)` até aqui).

alter table public.nota add constraint nota_escritorio_id_unico unique (escritorio_id, id);

alter table public.analise drop constraint analise_nota_id_fkey;
alter table public.analise add constraint analise_nota_fkey
  foreign key (escritorio_id, nota_id) references public.nota (escritorio_id, id) on delete cascade;

alter table public.analise_atual drop constraint analise_atual_nota_id_fkey;
alter table public.analise_atual add constraint analise_atual_nota_fkey
  foreign key (escritorio_id, nota_id) references public.nota (escritorio_id, id) on delete cascade;

alter table public.pendencia drop constraint pendencia_nota_id_fkey;
alter table public.pendencia add constraint pendencia_nota_fkey
  foreign key (escritorio_id, nota_id) references public.nota (escritorio_id, id) on delete cascade;

/* ---------- Contagens que várias funções refazem ---------- */

-- Refaz as contagens da causa a partir das pendências. Causa sem pendência aberta e sem baixa da
-- pessoa fica `obsoleta`; volta a `aberta` se uma pendência aberta aparecer.
create function privado.recalcular_causa(p_causa uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.causa c set
    pendencias_abertas = s.abertas,
    pendencias_total = s.total,
    notas_abertas = s.notas,
    primeira_emissao = s.primeira,
    ultima_emissao = s.ultima,
    severidade = coalesce(s.pior, c.severidade),
    atualizada_em = now()
  from (
    select count(*) filter (where p.situacao = 'aberta')::int as abertas,
           count(*) filter (where p.situacao <> 'obsoleta')::int as total,
           count(distinct p.nota_id) filter (where p.situacao = 'aberta')::int as notas,
           min((n.emitida_em at time zone 'America/Sao_Paulo')::date) filter (where p.situacao <> 'obsoleta') as primeira,
           max((n.emitida_em at time zone 'America/Sao_Paulo')::date) filter (where p.situacao <> 'obsoleta') as ultima,
           min(p.severidade) filter (where p.situacao <> 'obsoleta') as pior
    from public.pendencia p
    join public.nota n on n.id = p.nota_id
    where p.causa_id = p_causa
  ) s
  where c.id = p_causa;

  -- Situação da causa: com pendência aberta ela é `aberta`; sem nenhuma, deriva do que sobrou
  -- (corrigida, ignorada) ou fica `obsoleta` quando a reanálise não achou mais nada.
  update public.causa c set
    situacao = case
      when c.pendencias_abertas > 0 then 'aberta'::public.situacao_pendencia
      when c.situacao <> 'aberta' then c.situacao
      when b.corrigidas > 0 then 'corrigida'::public.situacao_pendencia
      when b.ignoradas > 0 then 'ignorada'::public.situacao_pendencia
      else 'obsoleta'::public.situacao_pendencia end,
    motivo_ignorar = case
      when c.pendencias_abertas > 0 then null
      when c.situacao <> 'aberta' then c.motivo_ignorar
      when b.corrigidas = 0 and b.ignoradas > 0 then b.motivo
      else null end,
    baixada_em = case
      when c.pendencias_abertas > 0 then null
      when c.situacao <> 'aberta' then c.baixada_em
      else b.ultima end,
    baixada_por = case when c.pendencias_abertas > 0 then null else c.baixada_por end
  from (
    select count(*) filter (where p.situacao = 'corrigida')::int as corrigidas,
           count(*) filter (where p.situacao = 'ignorada')::int as ignoradas,
           max(p.baixada_em) as ultima,
           (array_agg(p.motivo_ignorar) filter (where p.situacao = 'ignorada'))[1] as motivo
    from public.pendencia p where p.causa_id = p_causa
  ) b
  where c.id = p_causa;
end;
$$;

create function privado.recalcular_nota(p_nota uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.analise_atual a set
    pendencias_abertas = s.abertas,
    pior_severidade = s.pior,
    atualizada_em = now()
  from (
    select count(*)::int as abertas, min(p.severidade) as pior
    from public.pendencia p where p.nota_id = p_nota and p.situacao = 'aberta'
  ) s
  where a.nota_id = p_nota;
$$;

revoke all on function privado.recalcular_causa(uuid) from public, anon, authenticated;
revoke all on function privado.recalcular_nota(uuid) from public, anon, authenticated;

/* ---------- Cancelamento depois da análise ---------- */

create function privado.encerrar_pendencias_da_nota()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  causas uuid[];
begin
  select coalesce(array_agg(distinct p.causa_id), '{}') into causas
  from public.pendencia p where p.nota_id = new.id and p.situacao = 'aberta';

  update public.pendencia set situacao = 'obsoleta', atualizada_em = now()
  where nota_id = new.id and situacao = 'aberta';

  perform privado.recalcular_causa(c) from unnest(causas) as c;
  perform privado.recalcular_nota(new.id);
  return new;
end;
$$;
revoke all on function privado.encerrar_pendencias_da_nota() from public, anon, authenticated;

create trigger nota_cancelada_encerra_pendencias
  after update of situacao on public.nota
  for each row
  when (new.situacao = 'cancelada' and old.situacao is distinct from 'cancelada')
  execute function privado.encerrar_pendencias_da_nota();
