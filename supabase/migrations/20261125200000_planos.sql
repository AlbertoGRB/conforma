-- Spec 008: planos, teste grátis e cobrança. As tabelas e o seed dos três planos já existem
-- (20261125000100); aqui entram GRANT, teste de 14 dias na criação do escritório, funções de limite
-- e de situação da conta, auditoria e as rotinas diárias.

-- O webhook guarda de que objeto do Asaas o evento fala (cobrança ou assinatura), para o worker
-- buscar na API. É só um identificador do Asaas, sem dado de cliente.
alter table public.evento_asaas add column objeto_id text;

create index cobranca_aberta_idx on public.cobranca (escritorio_id, vencimento)
  where situacao in ('pendente', 'vencida');

/* ---------- GRANT: quem escreve é o servidor (service_role); a pessoa só lê o que cabe ---------- */

grant select on public.plano to authenticated;
-- Sem os ids do Asaas: a tela não precisa deles.
grant select (escritorio_id, plano, situacao, teste_ate, plano_proximo, proximo_vencimento,
              cancelada_em, apagar_em, atualizada_em)
  on public.assinatura to authenticated;
-- A política deixa só o dono ler; o GRANT esconde o id da cobrança no Asaas.
grant select (id, escritorio_id, valor_centavos, vencimento, situacao, forma, link_fatura, paga_em)
  on public.cobranca to authenticated;

grant select, insert, update on public.plano, public.assinatura, public.cobranca, public.evento_asaas
  to service_role;

/* ---------- Teste de 14 dias na criação do escritório ---------- */

-- Gatilho em vez de mexer em criar_escritorio: qualquer caminho que crie o escritório abre o teste.
create function privado.abrir_teste_do_escritorio()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.assinatura (escritorio_id, plano, situacao, teste_ate)
  values (new.id, 'escritorio', 'teste', now() + interval '14 days');
  return new;
end;
$$;

revoke all on function privado.abrir_teste_do_escritorio() from public, anon, authenticated;

create trigger escritorio_abre_teste after insert on public.escritorio
  for each row execute function privado.abrir_teste_do_escritorio();

-- Escritório que já existia entra no teste a partir da própria criação.
insert into public.assinatura (escritorio_id, plano, situacao, teste_ate)
select e.id, 'escritorio', 'teste', e.criado_em + interval '14 days'
from public.escritorio e
on conflict (escritorio_id) do nothing;

/* ---------- Uso, situação e limite ---------- */

-- CNPJ monitorado é cliente `ativo`; pessoa é membro mais convite ainda aberto.
create function privado.uso_do_escritorio(escritorio uuid)
returns table (cnpjs integer, pessoas integer)
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select count(*)::integer from public.cliente c
      where c.escritorio_id = escritorio and c.situacao = 'ativo'),
    (select count(*)::integer from public.membro m where m.escritorio_id = escritorio)
      + (select count(*)::integer from public.convite v
          where v.escritorio_id = escritorio
            and v.aceito_em is null and v.cancelado_em is null and v.expira_em > now());
$$;

-- Mesma regra de @conforma/dominio/plano (situacaoPelaData), para a rota barrar a escrita na hora
-- sem esperar a rotina diária. Dia civil de Brasília; 7 dias de tolerância depois do vencimento.
create function privado.situacao_da_conta(escritorio uuid)
returns public.situacao_conta
language sql
stable
security definer
set search_path = ''
as $$
  select (case
    when a.situacao = 'cancelada' or (a.cancelada_em is not null and a.cancelada_em <= now())
      then 'cancelada'
    when a.situacao = 'suspensa' then 'suspensa'
    when a.situacao = 'teste' then case when now() >= a.teste_ate then 'suspensa' else 'teste' end
    when atraso.dias is null or atraso.dias <= 0 then 'ativa'
    when atraso.dias <= 7 then 'atrasada'
    else 'suspensa'
  end)::public.situacao_conta
  from public.assinatura a
  left join lateral (
    select (now() at time zone 'America/Sao_Paulo')::date - min(c.vencimento) as dias
    from public.cobranca c
    where c.escritorio_id = a.escritorio_id and c.situacao in ('pendente', 'vencida')
  ) atraso on true
  where a.escritorio_id = escritorio;
$$;

-- Cabe mais um? É a mesma conta do domínio (cabeNoPlano). Usada pelas rotas de cliente e convite
-- e pelo cadastro automático da 003. Só olha o limite: conta suspensa quem barra é a situação.
create function privado.cabe_no_plano(escritorio uuid, o_que text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  limite_de_cnpjs integer;
  limite_de_pessoas integer;
  em_uso record;
begin
  if o_que is null or o_que not in ('cnpj', 'pessoa') then
    raise exception 'o_que_invalido' using errcode = '22023';
  end if;

  select p.limite_cnpjs, p.limite_pessoas into limite_de_cnpjs, limite_de_pessoas
    from public.assinatura a
    join public.plano p on p.codigo = a.plano
    where a.escritorio_id = escritorio;
  if not found then
    return false;
  end if;

  select * into em_uso from privado.uso_do_escritorio(escritorio);
  if o_que = 'cnpj' then
    return em_uso.cnpjs + 1 <= limite_de_cnpjs;
  end if;
  return limite_de_pessoas is null or em_uso.pessoas + 1 <= limite_de_pessoas;
end;
$$;

-- Quem tem sessão só consulta o próprio escritório; o service_role (sem pessoa) consulta qualquer um.
create function privado.exigir_acesso_ao_escritorio(escritorio uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null
     and escritorio not in (select privado.escritorios_do_usuario()) then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
end;
$$;

create function public.situacao_da_conta(escritorio uuid)
returns public.situacao_conta
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform privado.exigir_acesso_ao_escritorio(escritorio);
  return privado.situacao_da_conta(escritorio);
end;
$$;

create function public.cabe_no_plano(escritorio uuid, o_que text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform privado.exigir_acesso_ao_escritorio(escritorio);
  return privado.cabe_no_plano(escritorio, o_que);
end;
$$;

create function public.uso_do_plano(escritorio uuid)
returns table (cnpjs integer, pessoas integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform privado.exigir_acesso_ao_escritorio(escritorio);
  return query select u.cnpjs, u.pessoas from privado.uso_do_escritorio(escritorio) u;
end;
$$;

comment on function public.situacao_da_conta(uuid) is 'rpc: situação da conta do escritório (008)';
comment on function public.cabe_no_plano(uuid, text) is 'rpc: cabe mais um cnpj ou uma pessoa no plano (008)';
comment on function public.uso_do_plano(uuid) is 'rpc: CNPJs ativos e pessoas em uso (008)';

revoke all on function privado.uso_do_escritorio(uuid) from public, anon, authenticated;
revoke all on function privado.situacao_da_conta(uuid) from public, anon, authenticated;
revoke all on function privado.cabe_no_plano(uuid, text) from public, anon, authenticated;
revoke all on function privado.exigir_acesso_ao_escritorio(uuid) from public, anon, authenticated;
revoke all on function public.situacao_da_conta(uuid) from public, anon;
revoke all on function public.cabe_no_plano(uuid, text) from public, anon;
revoke all on function public.uso_do_plano(uuid) from public, anon;
grant execute on function privado.uso_do_escritorio(uuid) to service_role;
grant execute on function privado.situacao_da_conta(uuid) to service_role;
grant execute on function privado.cabe_no_plano(uuid, text) to service_role;
grant execute on function public.situacao_da_conta(uuid) to authenticated, service_role;
grant execute on function public.cabe_no_plano(uuid, text) to authenticated, service_role;
grant execute on function public.uso_do_plano(uuid) to authenticated, service_role;

/* ---------- Auditoria: assinar, trocar e cancelar ---------- */

create function privado.auditar_assinatura()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  acao text := case
    when old.asaas_assinatura_id is null and new.asaas_assinatura_id is not null then 'plano.assinado'
    when old.cancelada_em is null and new.cancelada_em is not null then 'plano.cancelado'
    when new.plano is distinct from old.plano or new.plano_proximo is distinct from old.plano_proximo
      then 'plano.trocado'
  end;
begin
  if acao is not null then
    insert into public.evento_auditoria (escritorio_id, usuario_id, acao, alvo_tipo, alvo_id, detalhes)
    values (new.escritorio_id, (select auth.uid()), acao, 'assinatura', new.escritorio_id,
            jsonb_build_object('plano', new.plano, 'plano_proximo', new.plano_proximo));
  end if;
  return new;
end;
$$;

revoke all on function privado.auditar_assinatura() from public, anon, authenticated;

create trigger assinatura_auditoria after update on public.assinatura
  for each row execute function privado.auditar_assinatura();

-- A coluna se chama atualizada_em, então não serve o carimbo genérico da 001.
create function privado.carimbar_assinatura()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.atualizada_em := now();
  return new;
end;
$$;

revoke all on function privado.carimbar_assinatura() from public, anon, authenticated;

create trigger assinatura_atualizada before update on public.assinatura
  for each row execute function privado.carimbar_assinatura();

/* ---------- Rotinas diárias (UTC) na fila rotinas ---------- */

-- 03h de Brasília: recalcula as situações pelas datas e manda os avisos do teste e do atraso.
select cron.schedule(
  'recalcular-situacoes', '0 6 * * *',
  $$select public.fila_enviar('rotinas', '{"rotina": "recalcular_situacoes"}'::jsonb)$$
);

-- Conta cancelada: aviso aos 60 e 85 dias e exclusão aos 90.
select cron.schedule(
  'apagar-contas-canceladas', '30 6 * * *',
  $$select public.fila_enviar('rotinas', '{"rotina": "apagar_contas_canceladas"}'::jsonb)$$
);

-- Nascem desligados, como os da 001: ligam depois do primeiro deploy validado.
select cron.alter_job(jobid, active := false)
from cron.job
where jobname in ('recalcular-situacoes', 'apagar-contas-canceladas');
