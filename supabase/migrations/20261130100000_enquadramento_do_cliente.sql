-- Enquadramento do cliente (Alberto, 26/11/2026): Lucro Real, Lucro Presumido, Real ou Presumido a
-- definir, Simples Nacional, Simples Nacional híbrido e MEI. O regime continua sendo o que a análise,
-- os avisos e o relatório leem; o enquadramento detalha o regime, e o banco mantém os dois coerentes.

create type public.enquadramento_cliente as enum (
  'lucro_real', 'lucro_presumido', 'real_ou_presumido', 'simples', 'simples_hibrido', 'mei'
);

alter table public.cliente add column enquadramento public.enquadramento_cliente;

update public.cliente set enquadramento = case regime
  when 'regular' then 'real_ou_presumido'::public.enquadramento_cliente
  when 'simples' then 'simples'::public.enquadramento_cliente
  when 'mei' then 'mei'::public.enquadramento_cliente
end
where regime is not null;

alter table public.cliente add constraint cliente_enquadramento_coerente check (
  regime is not distinct from case enquadramento
    when 'lucro_real' then 'regular'::public.regime_cliente
    when 'lucro_presumido' then 'regular'::public.regime_cliente
    when 'real_ou_presumido' then 'regular'::public.regime_cliente
    when 'simples' then 'simples'::public.regime_cliente
    when 'simples_hibrido' then 'simples'::public.regime_cliente
    when 'mei' then 'mei'::public.regime_cliente
  end
);

-- Quem escreve o enquadramento acerta o regime. Quem escreve só o regime (consulta de CNPJ, XML,
-- versões antigas da tela) ganha o enquadramento padrão daquele regime.
create function privado.coerencia_do_enquadramento()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  escreveu_enquadramento boolean;
begin
  if tg_op = 'INSERT' then
    escreveu_enquadramento := new.enquadramento is not null;
  else
    escreveu_enquadramento := new.enquadramento is distinct from old.enquadramento;
    if not escreveu_enquadramento and new.regime is not distinct from old.regime then
      return new;
    end if;
  end if;

  if escreveu_enquadramento then
    new.regime := case new.enquadramento
      when 'lucro_real' then 'regular'::public.regime_cliente
      when 'lucro_presumido' then 'regular'::public.regime_cliente
      when 'real_ou_presumido' then 'regular'::public.regime_cliente
      when 'simples' then 'simples'::public.regime_cliente
      when 'simples_hibrido' then 'simples'::public.regime_cliente
      when 'mei' then 'mei'::public.regime_cliente
    end;
  else
    new.enquadramento := case new.regime
      when 'regular' then 'real_ou_presumido'::public.enquadramento_cliente
      when 'simples' then 'simples'::public.enquadramento_cliente
      when 'mei' then 'mei'::public.enquadramento_cliente
    end;
  end if;
  return new;
end;
$$;

revoke all on function privado.coerencia_do_enquadramento() from public, anon, authenticated;

create trigger cliente_enquadramento before insert or update on public.cliente
  for each row execute function privado.coerencia_do_enquadramento();

grant insert (enquadramento) on public.cliente to authenticated;
grant update (enquadramento) on public.cliente to authenticated;
