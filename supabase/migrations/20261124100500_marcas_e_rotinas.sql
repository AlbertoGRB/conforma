-- Bucket privado das marcas (logo do escritório) e rotinas do pg_cron.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('marcas', 'marcas', false, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

-- Caminho: <escritorio_id>/logo.<ext>. A pasta é comparada como texto para uma pasta fora do
-- padrão nunca causar erro de conversão em outra linha do bucket.
create policy marcas_leitura on storage.objects for select to authenticated
  using (
    bucket_id = 'marcas'
    and (storage.foldername(name))[1] in (select e::text from privado.escritorios_do_usuario() e)
  );

create policy marcas_inclusao on storage.objects for insert to authenticated
  with check (
    bucket_id = 'marcas'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/logo\.(png|jpe?g|webp)$'
    and (storage.foldername(name))[1] in (
      select e.id::text from public.escritorio e
      where privado.tem_papel(e.id, array['dono']::public.papel[])
    )
  );

create policy marcas_troca on storage.objects for update to authenticated
  using (
    bucket_id = 'marcas'
    and (storage.foldername(name))[1] in (
      select e.id::text from public.escritorio e
      where privado.tem_papel(e.id, array['dono']::public.papel[])
    )
  )
  with check (
    bucket_id = 'marcas'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/logo\.(png|jpe?g|webp)$'
    and (storage.foldername(name))[1] in (
      select e.id::text from public.escritorio e
      where privado.tem_papel(e.id, array['dono']::public.papel[])
    )
  );

create policy marcas_remocao on storage.objects for delete to authenticated
  using (
    bucket_id = 'marcas'
    and (storage.foldername(name))[1] in (
      select e.id::text from public.escritorio e
      where privado.tem_papel(e.id, array['dono']::public.papel[])
    )
  );

-- Rotinas diárias (UTC). Janelas de limite têm no máximo um dia, então ontem já não conta.
select cron.schedule(
  'limpar-limite-taxa', '10 3 * * *',
  $$delete from privado.limite_taxa where janela_inicio < now() - interval '1 day'$$
);

-- Convite vencido e nunca aceito sai 30 dias depois do vencimento; a trilha já guarda o que importa.
select cron.schedule(
  'vencer-convites', '20 3 * * *',
  $$delete from public.convite where aceito_em is null and expira_em < now() - interval '30 days'$$
);

select cron.schedule(
  'limpar-cache-cnpj', '30 3 * * *',
  $$delete from public.cache_cnpj where consultado_em < now() - interval '7 days'$$
);

-- Os três jobs nascem desligados; são ligados depois do primeiro deploy validado.
select cron.alter_job(jobid, active := false)
from cron.job
where jobname in ('limpar-limite-taxa', 'vencer-convites', 'limpar-cache-cnpj');
