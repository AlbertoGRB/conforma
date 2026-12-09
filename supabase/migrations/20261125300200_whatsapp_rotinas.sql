-- Spec 016: as duas rotinas do WhatsApp. O pg_cron só enfileira o nome na fila `rotinas`; o worker executa.

-- Apaga o texto das mensagens com mais de `dias` dias (o histórico fica, sem o conteúdo) e limpa o arquivo
-- das filas, que pode guardar telefone de mensagem que falhou de vez.
create function public.mensagem_apagar_texto_antigo(dias integer default 90)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  apagadas integer;
begin
  update public.mensagem
     set texto = null, assunto = null, texto_apagado_em = now()
   where texto_apagado_em is null
     and (texto is not null or assunto is not null)
     and criada_em < now() - make_interval(days => dias);
  get diagnostics apagadas = row_count;

  delete from pgmq.a_mensagens where archived_at < now() - interval '7 days';
  delete from pgmq.a_whatsapp_eventos where archived_at < now() - interval '7 days';
  return apagadas;
end;
$$;

revoke all on function public.mensagem_apagar_texto_antigo(integer) from public, anon, authenticated;
grant execute on function public.mensagem_apagar_texto_antigo(integer) to service_role;

select cron.schedule(
  'apagar-texto-mensagem', '40 3 * * *',
  $$select pgmq.send('rotinas', '{"rotina": "apagar_texto_mensagem"}'::jsonb)$$
);
select cron.schedule(
  'conferir-whatsapp', '*/5 * * * *',
  $$select pgmq.send('rotinas', '{"rotina": "conferir_whatsapp"}'::jsonb)$$
);

-- Como as da 001, nascem desligadas: ligam depois do primeiro deploy validado do worker.
select cron.alter_job(jobid, active := false)
from cron.job
where jobname in ('apagar-texto-mensagem', 'conferir-whatsapp');
