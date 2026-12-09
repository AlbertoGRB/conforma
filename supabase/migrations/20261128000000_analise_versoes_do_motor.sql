-- 004: as versões do motor usadas nas análises vigentes de um cliente (ResumoDoCliente.versoesDoMotor).
-- O relatório do cliente (007) mostra a versão; cada motor entra uma vez por versão.
create function privado.versoes_do_motor(p_cliente uuid, p_competencia date)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(distinct m.versao order by m.versao), '[]'::jsonb)
  from public.analise_atual aa
  join public.analise a on a.id = aa.analise_id
  cross join lateral (values (a.versao_motor -> 'regimeRegular'), (a.versao_motor -> 'simplesNacional')) m(versao)
  where aa.cliente_id = p_cliente
    and aa.escritorio_id in (select privado.escritorios_do_usuario())
    and (p_competencia is null or aa.competencia = date_trunc('month', p_competencia)::date)
    and m.versao is not null
    and jsonb_typeof(m.versao) = 'object';
$$;
revoke all on function privado.versoes_do_motor(uuid, date) from public, anon, authenticated;

create function public.versoes_do_motor(p_cliente uuid, p_competencia date)
returns jsonb language sql stable security definer set search_path = ''
as $$ select privado.versoes_do_motor(p_cliente, p_competencia); $$;
comment on function public.versoes_do_motor(uuid, date) is 'rpc: versões do motor das análises vigentes do cliente na competência (004)';
revoke all on function public.versoes_do_motor(uuid, date) from public, anon;
grant execute on function public.versoes_do_motor(uuid, date) to authenticated;
