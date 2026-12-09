/**
 * Consumidor da fila `mensagens`: decide o canal na hora de enviar, confere intervalo, teto e janela
 * (o horário já foi reservado ao enfileirar; aqui só se confirma) e cai para o e-mail quando o
 * WhatsApp não serve. Telefone e texto nunca vão para o log.
 */
import { escolherCanal, limitesDoDia, proximoHorario } from "@conforma/dominio/mensagem";
import { podeEscrever } from "@conforma/dominio/plano";
import { ErroEvolution } from "../../../web/adapters/evolution/cliente.ts";
import { definirConsumidor, ErroTemporario, type ContextoDoConsumidor } from "../fila.ts";
import type { ContextoDoModulo } from "./contexto.ts";
import { resolverDestino, type DestinoResolvido } from "./destino.ts";
import { esquemaDaFilaMensagens } from "./formatos.ts";
import {
  FUSO_DO_ESCRITORIO,
  INTERVALO_MINIMO_NO_ENVIO_SEGUNDOS,
  TENTATIVAS_ANTES_DE_DESISTIR,
  type LinhaDeMensagem,
} from "./portas.ts";
import { registrarQueda } from "./queda.ts";

const ASSUNTO_PADRAO = "Aviso do seu escritório contábil";
const ESPERA_DO_WHATSAPP_SEGUNDOS = 30;
const ESPERA_DO_EMAIL_SEGUNDOS = 60;

export function consumidorDeMensagens(c: ContextoDoModulo) {
  async function encerrar(
    m: LinhaDeMensagem,
    situacao: LinhaDeMensagem["situacao"],
    erro: string | null,
    ctx: ContextoDoConsumidor,
  ) {
    await c.d.repo.atualizar(m.id, { situacao, erro });
    ctx.log("mensagem_encerrada", {
      mensagemId: m.id,
      situacao,
      ...(erro ? { motivo: erro } : {}),
    });
  }

  async function porEmail(
    m: LinhaDeMensagem,
    para: string,
    situacao: "enviada" | "caiu_para_email",
    motivo: string | null,
    ctx: ContextoDoConsumidor,
  ) {
    if (!m.texto) return encerrar(m, "falhou", "sem_texto", ctx);
    try {
      await c.d.email().enviar({ para, assunto: m.assunto ?? ASSUNTO_PADRAO, texto: m.texto });
    } catch {
      if (ctx.tentativas < TENTATIVAS_ANTES_DE_DESISTIR) {
        throw new ErroTemporario("e-mail indisponível", ESPERA_DO_EMAIL_SEGUNDOS);
      }
      return encerrar(m, "falhou", "email_falhou", ctx);
    }
    await c.d.repo.atualizar(m.id, {
      canal: "email",
      situacao,
      erro: motivo,
      enviadaEm: c.agora(),
    });
    ctx.log("mensagem_enviada", { mensagemId: m.id, canal: "email", situacao });
  }

  /** O WhatsApp não serviu para esta mensagem: vai por e-mail se o contato tiver, senão falha. */
  async function cairParaEmail(
    m: LinhaDeMensagem,
    destino: DestinoResolvido,
    motivo: string,
    ctx: ContextoDoConsumidor,
  ) {
    if (destino.email) return porEmail(m, destino.email, "caiu_para_email", motivo, ctx);
    return encerrar(m, "falhou", motivo, ctx);
  }

  return definirConsumidor({
    fila: "mensagens",
    esquema: esquemaDaFilaMensagens,
    visibilidadeSegundos: 120,
    maxTentativas: 8,
    async processar(payload, ctx) {
      const m = await c.d.repo.obter(payload.mensagemId);
      if (!m || m.situacao !== "na_fila") return;
      // conta suspensa ou cancelada não envia nada ao cliente do escritório (spec 008). Os avisos de
      // cobrança ao dono (membroUsuarioId) seguem, é por eles que a pessoa regulariza.
      if (m.contatoId) {
        const situacaoDaConta = await c.d.repo.situacaoDaConta(m.escritorioId);
        if (situacaoDaConta && !podeEscrever(situacaoDaConta)) {
          return encerrar(m, "descartada", "conta_suspensa", ctx);
        }
      }
      const preferencia = payload.preferencia ?? "auto";

      const destino = await resolverDestino(
        c.d.repo,
        m.escritorioId,
        m.contatoId
          ? { contatoId: m.contatoId }
          : m.membroUsuarioId
            ? { membroUsuarioId: m.membroUsuarioId }
            : { telefoneTeste: payload.telefone ?? "" },
        m.tipo,
      );
      if (!destino || (!destino.contatoId && !destino.membroUsuarioId && !destino.telefone)) {
        return encerrar(m, "falhou", "destino_inexistente", ctx);
      }
      if (!destino.recebeAvisos) return encerrar(m, "descartada", "nao_recebe_avisos", ctx);

      const numero = await c.d.repo.configuracao(m.escritorioId);
      const whatsapp = numero?.situacao === "conectado" ? "conectado" : "outro";
      const canal = escolherCanal(destino, whatsapp, preferencia);
      const queriaWhatsapp = escolherCanal(destino, "conectado", preferencia) === "whatsapp";

      if (canal === null) return encerrar(m, "falhou", "sem_canal", ctx);
      if (canal === "email" && destino.email) {
        return porEmail(
          m,
          destino.email,
          queriaWhatsapp ? "caiu_para_email" : "enviada",
          queriaWhatsapp ? "whatsapp_fora_do_ar" : null,
          ctx,
        );
      }
      if (!numero || !destino.telefone || !m.texto) {
        return encerrar(m, "falhou", m.texto ? "whatsapp_fora_do_ar" : "sem_texto", ctx);
      }

      const agora = c.agora();
      const dia = limitesDoDia(agora, FUSO_DO_ESCRITORIO);
      const quando = proximoHorario(
        agora,
        {
          janelaInicio: numero.janelaInicio,
          janelaFim: numero.janelaFim,
          fuso: FUSO_DO_ESCRITORIO,
        },
        await c.d.repo.enviadasNoDia(m.escritorioId, dia.inicio, dia.fim),
        numero.tetoDiario,
        await c.d.repo.ultimoEnvio(m.escritorioId),
        INTERVALO_MINIMO_NO_ENVIO_SEGUNDOS,
      );
      if (quando.getTime() - agora.getTime() > 1000) {
        await c.d.repo.atualizar(m.id, { agendadaPara: quando });
        // Nova mensagem na fila, e não `adiar`: a contagem de tentativas recomeça do zero.
        await c.fila.enviar(
          "mensagens",
          { ...payload },
          Math.ceil((quando.getTime() - agora.getTime()) / 1000),
        );
        ctx.log("mensagem_reagendada", { mensagemId: m.id });
        return;
      }

      try {
        const { idMensagem } = await c.d
          .canal()
          .enviarTexto(numero.instancia, destino.telefone, m.texto);
        await c.d.repo.atualizar(m.id, {
          canal: "whatsapp",
          situacao: "enviada",
          erro: null,
          enviadaEm: c.agora(),
          idExterno: idMensagem,
        });
        ctx.log("mensagem_enviada", { mensagemId: m.id, canal: "whatsapp", situacao: "enviada" });
      } catch (erro) {
        const tipo = erro instanceof ErroEvolution ? erro.tipo : "indisponivel";
        if (tipo === "indisponivel" && ctx.tentativas < TENTATIVAS_ANTES_DE_DESISTIR) {
          throw new ErroTemporario("WhatsApp indisponível", ESPERA_DO_WHATSAPP_SEGUNDOS);
        }
        // Chave recusada ou instância sumida: o número está fora do ar, não só esta mensagem.
        if (tipo === "nao_autorizado" || tipo === "nao_encontrado") await registrarQueda(c, numero);
        await cairParaEmail(m, destino, `whatsapp_${tipo}`, ctx);
      }
    },
  });
}
