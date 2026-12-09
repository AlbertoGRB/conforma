-- Spec 004 · Nota faltando: buraco de numeração (NF-e e NFC-e) e cliente sem nota no mês.
-- Só o service_role executa; as rotinas do pg_cron só enfileiram na fila `rotinas` e nascem desligadas.

-- Recalcula só as chaves (cliente, modelo, série) que uma análise marcou.
create function privado.recalcular_numeracao(p_limite integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  chave record;
  buraco record;
  existente public.nota_faltando%rowtype;
  antigas jsonb;
  contido jsonb;
  de_vivos bigint[];
  feitas integer := 0;
  esc uuid;
begin
  for chave in
    select m.cliente_id, m.modelo, m.serie from privado.numeracao_pendente m
    order by m.cliente_id limit least(greatest(p_limite, 1), 1000) for update skip locked
  loop
    select c.escritorio_id into esc from public.cliente c where c.id = chave.cliente_id;
    de_vivos := '{}';
    -- o que estava ignorado antes de qualquer encolhimento: é com isso que o intervalo novo se compara
    select coalesce(jsonb_agg(jsonb_build_object('de', f.numero_de, 'ate', f.numero_ate,
        'motivo', f.motivo, 'por', f.baixada_por)), '[]') into antigas
    from public.nota_faltando f
    where f.cliente_id = chave.cliente_id and f.tipo = 'numeracao' and f.modelo = chave.modelo
      and f.serie = chave.serie and f.situacao = 'ignorada';

    for buraco in
      select g.numero + 1 as de, g.proximo - 1 as ate
      from (
        select x.numero, lead(x.numero) over (order by x.numero) as proximo
        from (
          select distinct n.numero::bigint as numero from public.nota n
          where n.cliente_id = chave.cliente_id and n.modelo = chave.modelo
            and coalesce(n.serie, '') = chave.serie
            and n.situacao in ('lida', 'cancelada', 'fora_da_reforma')
            and n.numero ~ '^[0-9]{1,18}$'
        ) x
      ) g
      where g.proximo - g.numero > 1
    loop
      de_vivos := de_vivos || buraco.de;
      select * into existente from public.nota_faltando f
      where f.cliente_id = chave.cliente_id and f.tipo = 'numeracao' and f.modelo = chave.modelo
        and f.serie = chave.serie and f.numero_de = buraco.de;
      if found then
        update public.nota_faltando set numero_ate = buraco.ate, atualizada_em = now(),
          situacao = case when situacao = 'chegou' then 'aberta'::public.situacao_nota_faltando else situacao end
        where id = existente.id;
        continue;
      end if;
      select e into contido from jsonb_array_elements(antigas) e
      where (e->>'de')::bigint < buraco.de and (e->>'ate')::bigint >= buraco.ate limit 1;
      insert into public.nota_faltando (escritorio_id, cliente_id, tipo, modelo, serie, numero_de, numero_ate,
        situacao, motivo, baixada_por)
      values (esc, chave.cliente_id, 'numeracao', chave.modelo, chave.serie, buraco.de, buraco.ate,
        case when contido is not null then 'ignorada'::public.situacao_nota_faltando else 'aberta' end,
        (contido->>'motivo')::public.motivo_nota_faltando, (contido->>'por')::uuid);
    end loop;

    update public.nota_faltando set situacao = 'chegou', atualizada_em = now()
    where cliente_id = chave.cliente_id and tipo = 'numeracao' and modelo = chave.modelo
      and serie = chave.serie and situacao = 'aberta' and not (numero_de = any (de_vivos));

    delete from privado.numeracao_pendente
    where cliente_id = chave.cliente_id and modelo = chave.modelo and serie = chave.serie;
    feitas := feitas + 1;
  end loop;
  return feitas;
end;
$$;

-- Cliente ativo com nota em algum dos três meses antes e nenhuma na competência (mês anterior, a
-- partir do dia 6). Vira `chegou` quando a nota da competência entra ou o cliente deixa de ser ativo.
create function privado.avaliar_clientes_sem_nota(p_competencia date)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_comp date := coalesce(date_trunc('month', p_competencia)::date,
    case when extract(day from hoje) >= 6 then (date_trunc('month', hoje) - interval '1 month')::date end);
  novos integer := 0;
begin
  if v_comp is null then
    return 0;
  end if;

  insert into public.nota_faltando (escritorio_id, cliente_id, tipo, competencia)
  select c.escritorio_id, c.id, 'cliente_sem_nota', v_comp
  from public.cliente c
  where c.situacao = 'ativo'
    and exists (
      select 1 from public.nota n
      where n.cliente_id = c.id and n.situacao in ('lida', 'cancelada', 'fora_da_reforma')
        and n.competencia >= (v_comp - interval '3 months')::date and n.competencia < v_comp)
    and not exists (
      select 1 from public.nota n
      where n.cliente_id = c.id and n.situacao in ('lida', 'cancelada', 'fora_da_reforma') and n.competencia = v_comp)
  on conflict (cliente_id, competencia) where tipo = 'cliente_sem_nota' do nothing;
  get diagnostics novos = row_count;

  update public.nota_faltando f set situacao = 'chegou', atualizada_em = now()
  where f.tipo = 'cliente_sem_nota' and f.situacao = 'aberta'
    and (exists (select 1 from public.nota n where n.cliente_id = f.cliente_id and n.competencia = f.competencia
                 and n.situacao in ('lida', 'cancelada', 'fora_da_reforma'))
         or exists (select 1 from public.cliente c where c.id = f.cliente_id and c.situacao <> 'ativo'));
  return novos;
end;
$$;

revoke all on function privado.recalcular_numeracao(integer) from public, anon, authenticated;
revoke all on function privado.avaliar_clientes_sem_nota(date) from public, anon, authenticated;

create function public.recalcular_numeracao(p_limite integer)
returns integer language sql security definer set search_path = ''
as $$ select privado.recalcular_numeracao(p_limite); $$;
create function public.avaliar_clientes_sem_nota(p_competencia date)
returns integer language sql security definer set search_path = ''
as $$ select privado.avaliar_clientes_sem_nota(p_competencia); $$;

revoke all on function public.recalcular_numeracao(integer) from public, anon, authenticated;
revoke all on function public.avaliar_clientes_sem_nota(date) from public, anon, authenticated;
grant execute on function public.recalcular_numeracao(integer) to service_role;
grant execute on function public.avaliar_clientes_sem_nota(date) to service_role;

/* ---------- Rotinas: só enfileiram; nascem desligadas, como as da 001 e da 003 ---------- */

select cron.schedule('varrer-analises', '*/5 * * * *',
  $$select public.fila_enviar('rotinas', '{"rotina": "varrer_analises"}'::jsonb)$$);
select cron.schedule('conferir-numeracao', '*/10 * * * *',
  $$select public.fila_enviar('rotinas', '{"rotina": "conferir_numeracao"}'::jsonb)$$);
-- 9h de Brasília (12h UTC): a competência anterior vale a partir do dia 6.
select cron.schedule('conferir-cliente-sem-nota', '0 12 * * *',
  $$select public.fila_enviar('rotinas', '{"rotina": "conferir_cliente_sem_nota"}'::jsonb)$$);

select cron.alter_job(jobid, active := false)
from cron.job
where jobname in ('varrer-analises', 'conferir-numeracao', 'conferir-cliente-sem-nota');
