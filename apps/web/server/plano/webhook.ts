import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { ErroDeRota } from "../erros";
import { dependenciasDoPlano } from "./dependencias";

/** Só o que o webhook usa; o Asaas manda muito mais campo, e todo ele é ignorado. */
const eventoDoAsaas = z.object({
  id: z.string().min(1).max(100),
  event: z.string().min(1).max(100),
  payment: z.object({ id: z.string().min(1).max(100) }).optional(),
  subscription: z.object({ id: z.string().min(1).max(100) }).optional(),
});

/** Compara os hashes, que têm sempre o mesmo tamanho: o tempo não revela quantos caracteres bateram. */
function tokenConfere(recebido: string | null, esperado: string): boolean {
  if (!recebido) return false;
  const hash = (texto: string) => createHash("sha256").update(texto).digest();
  return timingSafeEqual(hash(recebido), hash(esperado));
}

/**
 * O webhook só avisa: grava o evento (uma vez por `id`) e enfileira. Quem muda a situação da conta
 * é o worker, depois de perguntar ao Asaas o que de fato aconteceu com a cobrança.
 */
export async function receberEventoDoAsaas(entrada: {
  token: string | null;
  corpoBruto: Uint8Array | null;
}): Promise<void> {
  const d = await dependenciasDoPlano();
  if (!tokenConfere(entrada.token, d.tokenDoWebhook())) {
    throw new ErroDeRota("SEM_SESSAO", "Token inválido.");
  }

  let json: unknown;
  try {
    json = JSON.parse(new TextDecoder().decode(entrada.corpoBruto ?? new Uint8Array()));
  } catch {
    throw new ErroDeRota("VALIDACAO", "O corpo não é um JSON válido.", [
      { campo: "corpo", codigo: "invalid_json" },
    ]);
  }
  const lido = eventoDoAsaas.safeParse(json);
  if (!lido.success) {
    throw new ErroDeRota("VALIDACAO", "Evento do Asaas inválido.", [
      { campo: "corpo", codigo: "invalid_type" },
    ]);
  }
  const evento = lido.data;

  const { novo, processado } = await d.eventos.registrar({
    id: evento.id,
    tipo: evento.event,
    objetoId: evento.payment?.id ?? evento.subscription?.id ?? null,
  });
  // Repetido e já processado: nada a fazer. Repetido e ainda não processado: o aviso anterior pode
  // ter se perdido antes de entrar na fila, então enfileira de novo (o worker processa uma vez só).
  if (novo || !processado) await d.eventos.enfileirar(evento.id);
}
