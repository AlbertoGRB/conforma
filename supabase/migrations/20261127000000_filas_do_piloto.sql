-- Base do piloto (specs 006 e 007): duas filas novas, a lista fechada e a limpeza do arquivo.
select pgmq.create('avisos');     -- 006: { avisoId, escritorioId, idRequisicao }
select pgmq.create('relatorios'); -- 007: { relatorioId, escritorioId, idRequisicao }

-- Lista fechada: as seis filas da onda 2 mais as duas do piloto. A assinatura não muda, então
-- as grants e o revoke da função original continuam valendo; aqui só se repetem por segurança.
create or replace function privado.fila_conhecida(fila text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select fila in (
    'lotes', 'analises', 'cobranca', 'mensagens', 'whatsapp_eventos', 'rotinas',
    'avisos', 'relatorios'
  );
$$;

revoke all on function privado.fila_conhecida(text) from public, anon, authenticated;
grant execute on function privado.fila_conhecida(text) to service_role;

-- Limpeza do arquivo das filas aos 30 dias, agora também com a_avisos e a_relatorios.
create or replace function public.fila_limpar_arquivo(dias integer default 30)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  apagadas integer := 0;
  parcial integer;
begin
  delete from pgmq.a_lotes where archived_at < now() - make_interval(days => dias);
  get diagnostics parcial = row_count;
  apagadas := apagadas + parcial;

  delete from pgmq.a_analises where archived_at < now() - make_interval(days => dias);
  get diagnostics parcial = row_count;
  apagadas := apagadas + parcial;

  delete from pgmq.a_cobranca where archived_at < now() - make_interval(days => dias);
  get diagnostics parcial = row_count;
  apagadas := apagadas + parcial;

  delete from pgmq.a_rotinas where archived_at < now() - make_interval(days => dias);
  get diagnostics parcial = row_count;
  apagadas := apagadas + parcial;

  delete from pgmq.a_avisos where archived_at < now() - make_interval(days => dias);
  get diagnostics parcial = row_count;
  apagadas := apagadas + parcial;

  delete from pgmq.a_relatorios where archived_at < now() - make_interval(days => dias);
  get diagnostics parcial = row_count;
  apagadas := apagadas + parcial;

  return apagadas;
end;
$$;

revoke all on function public.fila_limpar_arquivo(integer) from public, anon, authenticated;
grant execute on function public.fila_limpar_arquivo(integer) to service_role;
