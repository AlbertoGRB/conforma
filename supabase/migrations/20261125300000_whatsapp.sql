-- Spec 016: acesso às tabelas do WhatsApp de avisos. A forma delas está em 20261125000100.

-- O id que a Evolution dá à mensagem, para casar a entrega e a leitura que chegam pelo webhook.
alter table public.mensagem add column id_externo text;
create index mensagem_id_externo_idx on public.mensagem (escritorio_id, id_externo) where id_externo is not null;

alter table public.whatsapp_escritorio alter column resposta_automatica set default
  'Este número envia só avisos do escritório e não recebe mensagens. Para falar com a gente, use o canal de atendimento.';

create trigger whatsapp_escritorio_atualizado before update on public.whatsapp_escritorio
  for each row execute function privado.carimbar_atualizacao();

-- Qualquer pessoa da equipe vê a situação (a faixa de queda aparece para todos). O nome da instância,
-- o id do segredo e a hora do último alerta não saem do servidor.
grant select (escritorio_id, situacao, numero_mascarado, confirmou_dedicado_em, teto_diario,
  janela_inicio, janela_fim, resposta_automatica, canal_atendimento, caiu_em, atualizado_em)
  on public.whatsapp_escritorio to authenticated;
-- Conectar, desconectar e a situação passam só pelo servidor (service_role); o dono só ajusta a configuração.
grant update (teto_diario, janela_inicio, janela_fim, resposta_automatica, canal_atendimento)
  on public.whatsapp_escritorio to authenticated;

create policy whatsapp_escritorio_update on public.whatsapp_escritorio for update to authenticated
  using (privado.tem_papel(escritorio_id, array['dono']::public.papel[]))
  with check (privado.tem_papel(escritorio_id, array['dono']::public.papel[]));

-- Histórico: sem o texto (que some em 90 dias) e sem o hash do destino. Quem envia é só o worker.
grant select (id, escritorio_id, tipo, canal, destino_mascarado, situacao, criada_em, enviada_em)
  on public.mensagem to authenticated;
