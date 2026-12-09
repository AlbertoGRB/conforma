import type { EscolherCanal } from "./tipos.ts";

/**
 * WhatsApp só com telefone e o número conectado; e-mail só com e-mail. A preferência da mensagem
 * ("auto" usa a do contato, e na falta dela o WhatsApp) vem primeiro, e o outro canal é a reserva.
 */
export const escolherCanal: EscolherCanal = (contato, whatsapp, preferencia) => {
  const podeWhatsapp = whatsapp === "conectado" && Boolean(contato.telefone);
  const podeEmail = Boolean(contato.email);
  const primeiro = preferencia === "auto" ? (contato.canalPreferido ?? "whatsapp") : preferencia;
  if (primeiro === "whatsapp") return podeWhatsapp ? "whatsapp" : podeEmail ? "email" : null;
  return podeEmail ? "email" : podeWhatsapp ? "whatsapp" : null;
};
