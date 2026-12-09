-- O arquivo do pgmq (a_<fila>) guarda a mensagem depois de processada e nunca era limpo nas filas lotes,
-- analises, cobranca e rotinas. a_mensagens e a_whatsapp_eventos já têm a limpeza de 7 dias (016).
-- Aqui sai do arquivo o que tem mais de 30 dias. O pg_cron só enfileira o nome; o worker executa.
create function public.fila_limpar_arquivo(dias integer default 30)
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

  return apagadas;
end;
$$;

revoke all on function public.fila_limpar_arquivo(integer) from public, anon, authenticated;
grant execute on function public.fila_limpar_arquivo(integer) to service_role;

select cron.schedule(
  'limpar-arquivo-das-filas', '30 4 * * *',
  $$select public.fila_enviar('rotinas', '{"rotina": "limpar_arquivo_das_filas"}'::jsonb)$$
);

-- Nasce desligada, como as outras: o deploy validado liga.
select cron.alter_job(jobid, active := false)
from cron.job
where jobname = 'limpar-arquivo-das-filas';
