-- Spec 003 · Buckets privados da entrada e rotinas do pg_cron.

-- entrada: o lote enviado (ZIP ou XML soltos) e os arquivos da quarentena.
--   Caminho: <escritorio_id>/<lote_id>/<arquivo>. Até 100 MB.
-- xml: o XML de cada nota lida, guardado pelo prazo de retenção do escritório. Até 5 MB por XML.
-- Nenhuma política de propósito: só o service_role (servidor e worker) lê e escreve. A pessoa envia
-- por URL assinada de um caminho só e baixa por URL assinada de 60 s, que a trilha registra.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('entrada', 'entrada', false, 104857600,
    array['application/zip', 'application/x-zip-compressed', 'text/xml', 'application/xml']),
  ('xml', 'xml', false, 5242880, array['text/xml', 'application/xml'])
on conflict (id) do nothing;

-- Diárias, em UTC. Cada uma só enfileira na fila `rotinas`; quem trabalha é o worker.
-- pedir_notas roda às 8h de Brasília (11h UTC) e o worker escolhe os escritórios do dia.
select cron.schedule(
  'apagar-xml-vencido', '30 5 * * *',
  $$select public.fila_enviar('rotinas', '{"rotina": "apagar_xml_vencido"}'::jsonb)$$
);

select cron.schedule(
  'pedir-notas', '0 11 * * *',
  $$select public.fila_enviar('rotinas', '{"rotina": "pedir_notas"}'::jsonb)$$
);

-- O Message-ID só precisa valer enquanto o provedor ainda poderia repetir a entrega.
select cron.schedule(
  'limpar-email-recebido', '40 5 * * *',
  $$delete from privado.email_recebido where recebido_em < now() - interval '30 days'$$
);

-- Nascem desligadas, como as da 001; o deploy validado liga.
select cron.alter_job(jobid, active := false)
from cron.job
where jobname in ('apagar-xml-vencido', 'pedir-notas', 'limpar-email-recebido');
