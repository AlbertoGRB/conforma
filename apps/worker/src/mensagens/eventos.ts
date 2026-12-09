/**
 * Consumidor da fila `whatsapp_eventos`: o que a Evolution contou pelo webhook.
 * A mensagem recebida nunca chega aqui com o texto: o webhook descarta e só passa quem escreveu.
 */
import { hashDoDestino, mascararTelefone, type EventoWhatsapp } from "@conforma/dominio/mensagem";
import { definirConsumidor } from "../fila.ts";
import type { ContextoDoModulo } from "./contexto.ts";
import { esquemaDosEventos } from "./formatos.ts";
import { registrarQueda } from "./queda.ts";

const CHAVE_DA_RESPOSTA = "resposta-automatica";
const UM_DIA_MS = 24 * 3600 * 1000;
const PESO_DA_SITUACAO: Record<string, number> = { enviada: 1, entregue: 2, lida: 3 };

export function consumidorDeEventos(c: ContextoDoModulo) {
  async function tratar(evento: EventoWhatsapp): Promise<void> {
    const numero = await c.d.repo.configuracaoDaInstancia(evento.instancia);
    if (!numero) return;
    const escritorioId = numero.escritorioId;

    if (evento.tipo === "conexao") {
      if (evento.estado === "conectado") {
        await c.d.repo.atualizarNumero(escritorioId, {
          situacao: "conectado",
          caiuEm: null,
          ...(evento.numero ? { numeroMascarado: mascararTelefone(`+${evento.numero}`) } : {}),
        });
        c.log("whatsapp_conectado", { escritorioId });
        return;
      }
      // Fechar a conexão durante a leitura do QR ou depois de desconectar de propósito não é queda.
      if (evento.estado === "desconectado" && numero.situacao === "conectado") {
        await registrarQueda(c, numero);
      }
      return;
    }

    if (evento.tipo === "entrega") {
      const mensagem = await c.d.repo.porIdExterno(escritorioId, evento.idMensagemExterno);
      if (!mensagem) return;
      const atual = PESO_DA_SITUACAO[mensagem.situacao] ?? 0;
      if ((PESO_DA_SITUACAO[evento.situacao] ?? 0) > atual && atual > 0) {
        await c.d.repo.atualizar(mensagem.id, { situacao: evento.situacao });
      }
      return;
    }

    // Resposta automática: uma por pessoa a cada 24 h, pelo Mensageiro (que respeita intervalo e teto).
    if (numero.situacao !== "conectado") return;
    const desde = new Date(c.agora().getTime() - UM_DIA_MS);
    if (
      await c.d.repo.existeResposta(
        escritorioId,
        hashDoDestino(evento.de, c.d.segredoDoDestino),
        CHAVE_DA_RESPOSTA,
        desde,
      )
    ) {
      return;
    }
    await c.mensageiro.enfileirar({
      escritorioId,
      // O tipo `alerta` e a chave `resposta-automatica` marcam a resposta no histórico.
      tipo: "alerta",
      destino: { telefoneTeste: evento.de },
      preferencia: "whatsapp",
      assunto: "Resposta automática",
      texto: [numero.respostaAutomatica, numero.canalAtendimento].filter(Boolean).join("\n"),
      chaveDeduplicacao: CHAVE_DA_RESPOSTA,
    });
    c.log("resposta_automatica_enfileirada", { escritorioId });
  }

  return definirConsumidor({
    fila: "whatsapp_eventos",
    esquema: esquemaDosEventos,
    visibilidadeSegundos: 60,
    async processar(evento, ctx) {
      await tratar(evento);
      ctx.log("evento_tratado", { tipoDoEvento: evento.tipo });
    },
  });
}
