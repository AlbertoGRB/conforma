-- 017 · IA redatora: acesso à configuração, uso do mês e o teto de textos por escritório.

/* ---------- config_ia: todo membro lê, só o dono liga, desliga e muda o tom ---------- */

grant select on public.config_ia to authenticated;
grant insert (escritorio_id, ligada, tom) on public.config_ia to authenticated;
grant update (ligada, tom) on public.config_ia to authenticated;

create policy config_ia_insert on public.config_ia for insert to authenticated
  with check (privado.tem_papel(escritorio_id, array['dono']::public.papel[]));
create policy config_ia_update on public.config_ia for update to authenticated
  using (privado.tem_papel(escritorio_id, array['dono']::public.papel[]))
  with check (privado.tem_papel(escritorio_id, array['dono']::public.papel[]));

-- A hora da mudança é do banco, nunca de quem pede.
create function privado.carimbar_config_ia()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.atualizada_em := now();
  return new;
end;
$$;

revoke all on function privado.carimbar_config_ia() from public, anon, authenticated;

create trigger config_ia_carimbo before insert or update on public.config_ia
  for each row execute function privado.carimbar_config_ia();

/* ---------- uso_ia: todo membro lê; quem grava é só o servidor, pelas funções abaixo ---------- */

grant select on public.uso_ia to authenticated;

-- O mês do uso é o de São Paulo, para o contador virar à meia-noite do escritório.
create function privado.mes_do_uso()
returns date
language sql
stable
set search_path = ''
as $$
  select date_trunc('month', now() at time zone 'America/Sao_Paulo')::date;
$$;

revoke all on function privado.mes_do_uso() from public, anon, authenticated;
grant execute on function privado.mes_do_uso() to service_role;

-- Reserva um texto de IA no mês, só se ainda couber no teto. O upsert trava a linha do mês,
-- então chamadas paralelas nunca passam do teto. Devolve false quando o teto já foi usado.
create function privado.reservar_texto_ia(escritorio uuid, teto int)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  usadas int;
begin
  if escritorio is null or teto is null then
    raise exception 'ia_parametros_invalidos' using errcode = '22023';
  end if;
  if teto < 1 then
    return false;
  end if;

  insert into public.uso_ia as u (escritorio_id, mes, chamadas)
  values (escritorio, privado.mes_do_uso(), 1)
  on conflict on constraint uso_ia_pkey do update set chamadas = u.chamadas + 1
    where u.chamadas < teto
  returning u.chamadas into usadas;

  return found;
end;
$$;

-- Soma ao uso do mês: textos que caíram na reserva e tokens gastos. As chamadas entram
-- por reservar_texto_ia; aqui só entram se quem chama as contou por fora.
create function privado.registrar_uso_ia(
  escritorio uuid, novas_chamadas int, novas_reservas int, entrada bigint, saida bigint
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if escritorio is null or novas_chamadas is null or novas_reservas is null
     or entrada is null or saida is null
     or novas_chamadas < 0 or novas_reservas < 0 or entrada < 0 or saida < 0 then
    raise exception 'ia_parametros_invalidos' using errcode = '22023';
  end if;

  insert into public.uso_ia as u (escritorio_id, mes, chamadas, reservas, tokens_entrada, tokens_saida)
  values (escritorio, privado.mes_do_uso(), novas_chamadas, novas_reservas, entrada, saida)
  on conflict on constraint uso_ia_pkey do update set
    chamadas = u.chamadas + excluded.chamadas,
    reservas = u.reservas + excluded.reservas,
    tokens_entrada = u.tokens_entrada + excluded.tokens_entrada,
    tokens_saida = u.tokens_saida + excluded.tokens_saida;
end;
$$;

revoke all on function privado.reservar_texto_ia(uuid, int) from public, anon, authenticated;
revoke all on function privado.registrar_uso_ia(uuid, int, int, bigint, bigint)
  from public, anon, authenticated;
grant execute on function privado.reservar_texto_ia(uuid, int) to service_role;
grant execute on function privado.registrar_uso_ia(uuid, int, int, bigint, bigint) to service_role;

-- Portas para o servidor (service_role). Os wrappers são security invoker de propósito:
-- quem não pode executar a função de dentro também não passa por aqui.
create function public.reservar_texto_ia(escritorio uuid, teto int)
returns boolean
language sql
set search_path = ''
as $$
  select privado.reservar_texto_ia(escritorio, teto);
$$;

create function public.registrar_uso_ia(
  escritorio uuid, novas_chamadas int, novas_reservas int, entrada bigint, saida bigint
)
returns void
language sql
set search_path = ''
as $$
  select privado.registrar_uso_ia(escritorio, novas_chamadas, novas_reservas, entrada, saida);
$$;

revoke all on function public.reservar_texto_ia(uuid, int) from public, anon, authenticated;
revoke all on function public.registrar_uso_ia(uuid, int, int, bigint, bigint)
  from public, anon, authenticated;
grant execute on function public.reservar_texto_ia(uuid, int) to service_role;
grant execute on function public.registrar_uso_ia(uuid, int, int, bigint, bigint) to service_role;
