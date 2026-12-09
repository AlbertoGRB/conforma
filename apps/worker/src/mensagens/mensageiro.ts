/**
 * O Mensageiro de verdade: grava a mensagem (com o destino só em máscara e hash), reserva o horário do
 * WhatsApp e enfileira na fila `mensagens`. A 003, a 006, a 008 e a 013 só enfileiram por aqui; o envio
 * sai do consumidor, nunca do chamador.
 */
import {
  escolherCanal,
  hashDoDestino,
  limitesDoDia,
  mascararEmail,
  mascararTelefone,
  proximoHorario,
  sortearIntervalo,
  type Mensageiro,
  type MensagemDaFilaMensagens,
} from "@conforma/dominio/mensagem";
import { criarClienteDoBanco, criarFilaPeloBanco } from "../adaptadores/banco.ts";
import { exigirVariavel } from "../ambiente.ts";
import type { PortaFila } from "../fila.ts";
import { resolverDestino } from "./destino.ts";
import { FUSO_DO_ESCRITORIO, type RepositorioMensagens } from "./portas.ts";
import { criarRepositorioMensagens } from "./repositorio.ts";

export type DependenciasDoMensageiro = {
  repo: RepositorioMensagens;
  fila: PortaFila;
  agora: () => Date;
  aleatorio: () => number;
  segredoDoDestino: string;
};

export function criarMensageiroCom(d: DependenciasDoMensageiro): Mensageiro {
  return {
    async enfileirar(m) {
      const destino = await resolverDestino(d.repo, m.escritorioId, m.destino, m.tipo);
      if (!destino) throw new Error("destino da mensagem não existe mais");

      const identidade = destino.telefone ?? destino.email ?? destino.contatoId ?? "";
      const agora = d.agora();
      const linha = await d.repo.gravar({
        escritorioId: m.escritorioId,
        tipo: m.tipo,
        canal: null,
        contatoId: destino.contatoId,
        membroUsuarioId: destino.membroUsuarioId,
        destinoMascarado: destino.telefone
          ? mascararTelefone(destino.telefone)
          : destino.email
            ? mascararEmail(destino.email)
            : "sem telefone nem e-mail",
        destinoHash: hashDoDestino(identidade, d.segredoDoDestino),
        chaveDeduplicacao: m.chaveDeduplicacao,
        assunto: m.assunto,
        texto: m.texto,
        situacao: destino.recebeAvisos ? "na_fila" : "descartada",
        erro: destino.recebeAvisos ? null : "nao_recebe_avisos",
        agendadaPara: agora,
      });
      if (!destino.recebeAvisos) return { mensagemId: linha.id };

      if (await d.repo.existeIgualAnterior(linha)) {
        await d.repo.atualizar(linha.id, { situacao: "descartada", erro: "duplicada" });
        return { mensagemId: linha.id };
      }

      const config = await d.repo.configuracao(m.escritorioId);
      const whatsapp = config?.situacao === "conectado" ? "conectado" : "outro";
      const canal = escolherCanal(destino, whatsapp, m.preferencia);
      let agendadaPara = agora;
      if (canal === "whatsapp" && config) {
        const dia = limitesDoDia(agora, FUSO_DO_ESCRITORIO);
        agendadaPara = proximoHorario(
          agora,
          {
            janelaInicio: config.janelaInicio,
            janelaFim: config.janelaFim,
            fuso: FUSO_DO_ESCRITORIO,
          },
          await d.repo.reservadasNoDia(m.escritorioId, dia.inicio, dia.fim),
          config.tetoDiario,
          await d.repo.ultimaReserva(m.escritorioId),
          sortearIntervalo(d.aleatorio()),
        );
      }
      await d.repo.atualizar(linha.id, { canal, agendadaPara });

      const payload: MensagemDaFilaMensagens = {
        mensagemId: linha.id,
        preferencia: m.preferencia,
        ...("telefoneTeste" in m.destino ? { telefone: m.destino.telefoneTeste } : {}),
      };
      const atraso = Math.max(0, Math.ceil((agendadaPara.getTime() - agora.getTime()) / 1000));
      await d.fila.enviar("mensagens", payload, atraso);
      return { mensagemId: linha.id };
    },
  };
}

/** A versão que o `servidor.ts` instala: monta o próprio acesso ao banco e à fila. */
export function criarMensageiro(): Mensageiro {
  const banco = criarClienteDoBanco();
  return criarMensageiroCom({
    repo: criarRepositorioMensagens(banco),
    fila: criarFilaPeloBanco(banco),
    agora: () => new Date(),
    aleatorio: Math.random,
    segredoDoDestino: exigirVariavel("DESTINO_HASH_SEGREDO"),
  });
}
