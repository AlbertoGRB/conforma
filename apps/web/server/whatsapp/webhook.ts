import { createHash, timingSafeEqual } from "node:crypto";
import type { EventoWhatsapp } from "@conforma/dominio/mensagem";
import { dependencias } from "../dependencias";
import { ErroDeRota } from "../erros";
import { CABECALHO_TOKEN_WHATSAPP } from "@/shared/contratos/v1-whatsapp";
import { dependenciasDaWhatsapp } from "./dependencias";

const UM_DIA = 24 * 3600;
export const TETO_DE_RESPOSTAS_POR_DIA = 200;

/** Compara os hashes, então o tempo não depende de onde os dois textos começam a diferir nem do tamanho. */
export function tokensIguais(recebido: string, esperado: string): boolean {
  const a = createHash("sha256").update(recebido).digest();
  const b = createHash("sha256").update(esperado).digest();
  return timingSafeEqual(a, b);
}

const objeto = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const texto = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);
const soDigitos = (jid: string) => jid.split("@")[0]?.replace(/\D/g, "") ?? "";

/**
 * Traduz o payload da Evolution para o formato da fila. O texto da mensagem recebida nunca sai daqui:
 * só o remetente e o id do evento seguem adiante.
 */
export function traduzirEvento(instancia: string, bruto: unknown): EventoWhatsapp | null {
  const p = objeto(bruto);
  const nome = texto(p["event"])?.toUpperCase().replaceAll(".", "_");
  const dados = objeto(p["data"]);

  if (nome === "CONNECTION_UPDATE") {
    const estado = texto(dados["state"]);
    const quando = texto(p["date_time"]) ?? String(Date.now());
    if (estado === "open") {
      const numero = soDigitos(texto(p["sender"]) ?? "");
      return {
        tipo: "conexao",
        instancia,
        estado: "conectado",
        ...(/^\d{8,15}$/.test(numero) ? { numero } : {}),
        idEvento: `conexao:open:${quando}`,
      };
    }
    if (estado === "close") {
      return {
        tipo: "conexao",
        instancia,
        estado: "desconectado",
        idEvento: `conexao:close:${quando}`,
      };
    }
    if (estado === "connecting") {
      return {
        tipo: "conexao",
        instancia,
        estado: "aguardando_qr",
        idEvento: `conexao:connecting:${quando}`,
      };
    }
    return null;
  }

  if (nome === "MESSAGES_UPDATE") {
    const id = texto(dados["keyId"]) ?? texto(objeto(dados["key"])["id"]);
    const status = texto(dados["status"])?.toUpperCase();
    const minhas = dados["fromMe"] !== false;
    if (!id || !minhas) return null;
    const situacao =
      status === "DELIVERY_ACK"
        ? "entregue"
        : status === "READ" || status === "PLAYED"
          ? "lida"
          : null;
    if (!situacao) return null;
    return {
      tipo: "entrega",
      instancia,
      idMensagemExterno: id,
      situacao,
      idEvento: `${id}:${situacao}`,
    };
  }

  if (nome === "MESSAGES_UPSERT") {
    const chave = objeto(dados["key"]);
    const id = texto(chave["id"]);
    const jid = texto(chave["remoteJid"]);
    if (!id || !jid || chave["fromMe"] === true) return null;
    // Só conversa de pessoa: grupo, status e lista de transmissão não recebem resposta automática.
    if (!jid.endsWith("@s.whatsapp.net")) return null;
    const digitos = soDigitos(jid);
    if (!/^[1-9]\d{7,14}$/.test(digitos)) return null;
    return { tipo: "recebida", instancia, de: `+${digitos}`, idEvento: id };
  }

  return null;
}

/**
 * Confere o segredo da instância e enfileira o evento. Token errado, instância desconhecida e
 * instância sem segredo respondem igual (401), e nada muda.
 */
export async function receberWebhook(
  instancia: string,
  token: string | null,
  corpoBruto: Uint8Array,
): Promise<void> {
  const d = await dependencias();
  const w = await dependenciasDaWhatsapp();

  const guardado = await w.repositorio.segredoDaInstancia(instancia);
  const confere = tokensIguais(token ?? "", guardado?.segredo ?? "sem-segredo");
  if (!guardado || !token || !confere) {
    throw new ErroDeRota("SEM_SESSAO", "Token inválido.");
  }

  let bruto: unknown;
  try {
    bruto = JSON.parse(new TextDecoder().decode(corpoBruto));
  } catch {
    throw new ErroDeRota("VALIDACAO", "O corpo não é um JSON válido.", [
      { campo: "corpo", codigo: "invalid_json" },
    ]);
  }

  const evento = traduzirEvento(instancia, bruto);
  if (!evento) return; // evento que não nos interessa: 200 e segue

  // Sem chave de idempotência aqui: se `filas.enviar` falhar, a Evolution repete e o evento entra.
  // A repetição que chega com a fila de pé é tratada pelo consumidor, que é idempotente.
  if (evento.tipo === "recebida") {
    const teto = await d.consumirLimite(
      `whatsapp_resposta:${instancia}`,
      TETO_DE_RESPOSTAS_POR_DIA,
      UM_DIA,
    );
    if (!teto.permitido) return;
  }

  await w.filas.enviar("whatsapp_eventos", evento);
}

export { CABECALHO_TOKEN_WHATSAPP };
