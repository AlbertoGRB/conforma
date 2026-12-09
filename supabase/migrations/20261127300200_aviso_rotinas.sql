-- Spec 006 · Rotina `varrer_avisos`: o pg_cron só enfileira o nome na fila `rotinas`; o worker executa.
select cron.schedule(
  'varrer-avisos', '*/5 * * * *',
  $$select pgmq.send('rotinas', '{"rotina": "varrer_avisos"}'::jsonb)$$
);

-- Como as outras, nasce desligada até o primeiro deploy validado do worker.
select cron.alter_job(jobid, active := false) from cron.job where jobname = 'varrer-avisos';
