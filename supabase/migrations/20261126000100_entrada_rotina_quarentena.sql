-- Spec 003 · Quarentena vencida sai do Storage e da tabela pelo prazo de retenção do escritório.
-- Só enfileira na fila rotinas; quem trabalha é o worker (rotina limpar_quarentena_vencida).
select cron.schedule(
  'limpar-quarentena-vencida', '50 5 * * *',
  $$select public.fila_enviar('rotinas', '{"rotina": "limpar_quarentena_vencida"}'::jsonb)$$
);

-- Nasce desligada, como as outras: o deploy validado liga.
select cron.alter_job(jobid, active := false)
from cron.job
where jobname = 'limpar-quarentena-vencida';
