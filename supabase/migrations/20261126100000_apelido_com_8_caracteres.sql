-- O sufixo do apelido do e-mail de entrada tinha 16 bits (4 hex): dava para varrer os 65 mil endereços de um nome.
-- Agora são 32 bits (8 hex). Apelidos que já existem continuam valendo; o dono pode trocar quando quiser.
create or replace function privado.apelido_novo(base text)
returns text
language plpgsql
set search_path = ''
as $$
declare
  limpo text;
  candidato text;
begin
  limpo := lower(translate(
    coalesce(base, ''),
    'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ',
    'aaaaaeeeeiiiiooooouuuucnaaaaaeeeeiiiiooooouuuucn'
  ));
  limpo := btrim(left(btrim(regexp_replace(limpo, '[^a-z0-9]+', '-', 'g'), '-'), 40), '-');
  if length(limpo) < 3 then
    limpo := 'escritorio';
  end if;
  loop
    candidato := limpo || '-' || substr(md5(gen_random_uuid()::text), 1, 8);
    exit when not exists (select 1 from public.config_entrada c where c.apelido = candidato);
  end loop;
  return candidato;
end;
$$;
