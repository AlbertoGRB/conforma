import type { ContextoDoModulo } from "./contexto.ts";
import { HORAS_ENTRE_ALERTAS, type ConfigDoNumero } from "./portas.ts";

const ASSUNTO = "WhatsApp de avisos desconectado";
const TEXTO =
  "O número de WhatsApp que envia os avisos do escritório está desconectado. " +
  "Enquanto isso, os avisos saem por e-mail. " +
  "Abra Conexões, WhatsApp de avisos, no Conforma e leia o QR code de novo para reconectar.";

/** O número saiu do ar: marca a queda (uma vez) e avisa os donos, no máximo uma vez a cada 6 h. */
export async function registrarQueda(c: ContextoDoModulo, numero: ConfigDoNumero): Promise<void> {
  if (numero.situacao !== "caiu") {
    await c.d.repo.atualizarNumero(numero.escritorioId, { situacao: "caiu", caiuEm: c.agora() });
    c.log("whatsapp_caiu", { escritorioId: numero.escritorioId });
  }
  await alertarDonos(c, numero);
}

export async function alertarDonos(c: ContextoDoModulo, numero: ConfigDoNumero): Promise<void> {
  const agora = c.agora();
  const limite = HORAS_ENTRE_ALERTAS * 3600 * 1000;
  if (numero.alertadoEm && agora.getTime() - numero.alertadoEm.getTime() < limite) return;

  // Marca antes de enfileirar: se o worker cair no meio, o alerta repete em 6 h em vez de duplicar.
  await c.d.repo.atualizarNumero(numero.escritorioId, { alertadoEm: agora });
  for (const usuarioId of await c.d.repo.donosDoEscritorio(numero.escritorioId)) {
    try {
      await c.mensageiro.enfileirar({
        escritorioId: numero.escritorioId,
        tipo: "alerta",
        destino: { membroUsuarioId: usuarioId },
        preferencia: "email",
        assunto: ASSUNTO,
        texto: TEXTO,
        chaveDeduplicacao: `queda-whatsapp:${agora.toISOString()}`,
      });
    } catch {
      // um dono sem e-mail não impede o alerta dos outros
      c.log("whatsapp_alerta_falhou", { escritorioId: numero.escritorioId });
    }
  }
  c.log("whatsapp_alerta_enviado", { escritorioId: numero.escritorioId });
}
