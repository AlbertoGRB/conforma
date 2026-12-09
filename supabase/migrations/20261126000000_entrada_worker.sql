-- Spec 003 · O que o worker da fila `lotes` precisa do banco, e o plano (008) no cadastro automático.

/* ---------- Cadastro automático respeita o limite do plano ---------- */

-- Mesma assinatura da 20261125100000. Cabendo no plano o cliente nasce ativo; no limite, nasce pausado
-- (spec 008): a nota entra, mas o CNPJ não conta nem é analisado até a conta crescer.
create or replace function public.cadastrar_cliente_do_xml(
  p_escritorio uuid,
  p_cnpj text,
  p_razao_social text,
  p_nome_fantasia text default null,
  p_regime public.regime_cliente default null,
  p_uf text default null,
  p_municipio_ibge text default null,
  p_situacao_cadastral text default null
)
returns table (cliente_id uuid, criado boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  novo uuid;
  situacao_nova public.situacao_cliente;
begin
  situacao_nova := case when privado.cabe_no_plano(p_escritorio, 'cnpj') then 'ativo' else 'pausado' end;

  insert into public.cliente (escritorio_id, cnpj, razao_social, nome_fantasia, regime, uf, municipio_ibge,
    situacao_cadastral, situacao, origem)
  values (p_escritorio, p_cnpj, left(btrim(p_razao_social), 200), left(p_nome_fantasia, 200), p_regime, p_uf,
    p_municipio_ibge, left(p_situacao_cadastral, 100), situacao_nova, 'xml')
  on conflict (escritorio_id, cnpj) do nothing
  returning id into novo;

  if novo is not null then
    return query select novo, true;
  else
    return query select c.id, false from public.cliente c where c.escritorio_id = p_escritorio and c.cnpj = p_cnpj;
  end if;
end;
$$;

/* ---------- Assinatura registrada depois do resumo ---------- */

-- No upload a assinatura não bloqueia e custa ~12 ms por nota; o worker grava a nota primeiro, fecha o
-- resumo do lote e só então confere e registra a assinatura, em grupos.
create function public.registrar_assinaturas(
  p_escritorio uuid,
  p_notas uuid[],
  p_valores public.assinatura_nota[]
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  total integer;
begin
  if cardinality(p_notas) <> cardinality(p_valores) then
    raise exception 'tamanhos_diferentes' using errcode = '22023';
  end if;
  update public.nota n set assinatura = v.valor
  from unnest(p_notas, p_valores) as v(id, valor)
  where n.id = v.id and n.escritorio_id = p_escritorio and n.assinatura is distinct from v.valor;
  get diagnostics total = row_count;
  return total;
end;
$$;

revoke all on function public.registrar_assinaturas(uuid, uuid[], public.assinatura_nota[]) from public, anon, authenticated;
grant execute on function public.registrar_assinaturas(uuid, uuid[], public.assinatura_nota[]) to service_role;
