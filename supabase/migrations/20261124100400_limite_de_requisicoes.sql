-- Limite de requisições: janela fixa, contador no Postgres, vale entre instâncias do web.

create unlogged table privado.limite_taxa (
  chave text primary key,
  janela_inicio timestamptz not null,
  contagem int not null
);
revoke all on privado.limite_taxa from public, anon, authenticated;

-- Atômica: o upsert trava a linha da chave, então chamadas paralelas não passam do máximo.
-- A contagem para em maximo + 1 para não crescer sem fim sob ataque.
create function privado.consumir_limite(chave text, maximo int, janela_segundos int)
returns table (permitido boolean, restante int, reinicia_em timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  agora timestamptz := clock_timestamp();
  linha privado.limite_taxa;
begin
  if chave is null or length(chave) = 0 or length(chave) > 200
     or maximo is null or maximo < 1 or janela_segundos is null or janela_segundos < 1 then
    raise exception 'limite_parametros_invalidos' using errcode = '22023';
  end if;

  insert into privado.limite_taxa as t (chave, janela_inicio, contagem)
  values (chave, agora, 1)
  on conflict on constraint limite_taxa_pkey do update set
    janela_inicio = case
      when t.janela_inicio + make_interval(secs => janela_segundos) <= agora then agora
      else t.janela_inicio end,
    contagem = case
      when t.janela_inicio + make_interval(secs => janela_segundos) <= agora then 1
      else least(t.contagem + 1, maximo + 1) end
  returning t.* into linha;

  permitido := linha.contagem <= maximo;
  restante := greatest(maximo - linha.contagem, 0);
  reinicia_em := linha.janela_inicio + make_interval(secs => janela_segundos);
  return next;
end;
$$;

revoke all on function privado.consumir_limite(text, int, int) from public, anon, authenticated;
grant execute on function privado.consumir_limite(text, int, int) to service_role;

-- Porta de entrada para o servidor (service_role). O wrapper é security invoker de propósito:
-- quem não pode executar a de dentro também não passa por aqui.
create function public.consumir_limite(chave text, maximo int, janela_segundos int)
returns table (permitido boolean, restante int, reinicia_em timestamptz)
language sql
set search_path = ''
as $$
  select * from privado.consumir_limite(chave, maximo, janela_segundos);
$$;

revoke all on function public.consumir_limite(text, int, int) from public, anon, authenticated;
grant execute on function public.consumir_limite(text, int, int) to service_role;
