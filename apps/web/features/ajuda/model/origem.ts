import type { RespostaDoAssistente } from "@/shared/contratos/v1-ajuda";

const MOTIVO: Record<string, string> = {
  desligada: "A IA está desligada nas configurações do escritório.",
  sem_chave: "A IA não está configurada neste ambiente.",
  limite_por_minuto: "A IA atingiu o limite de uso por agora.",
  teto_mensal: "O escritório usou todos os textos de IA do mês.",
  tempo_esgotado: "A IA demorou demais para responder.",
  ia_indisponivel: "A IA não respondeu agora.",
  erro_interno: "A IA não respondeu agora.",
};

/** A linha que diz de onde veio a resposta, para a pessoa saber quanto confiar nela. */
export function textoDaOrigem(r: RespostaDoAssistente): string {
  if (r.origem === "ia") {
    return "Explicado pela IA com o que esta tela mostra. Confira antes de agir.";
  }
  const motivo = r.motivo?.startsWith("resposta_recusada")
    ? "A resposta da IA não passou na conferência de segurança."
    : (MOTIVO[r.motivo ?? ""] ?? "");
  return `Resposta do manual. ${motivo}`.trim();
}
