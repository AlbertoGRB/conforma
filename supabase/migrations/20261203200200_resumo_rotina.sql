-- Spec 013 · Rotina `resumo-da-manha`: dias úteis às 7h30 de Brasília (10h30 UTC). O pg_cron só enfileira o
-- nome na fila `rotinas`; o worker monta e entrega. Feriado nacional o worker decide pelo domínio.
select cron.schedule(
  'resumo-da-manha', '30 10 * * 1-5',
  $$select public.fila_enviar('rotinas', '{"rotina": "resumo_da_manha"}'::jsonb)$$
);

-- Como as outras, nasce desligada até o primeiro deploy validado do worker com a IA.
select cron.alter_job(jobid, active := false) from cron.job where jobname = 'resumo-da-manha';
