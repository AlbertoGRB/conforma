import type { ResponseCreateParamsNonStreaming } from "openai/resources/responses/responses";

export const MODELO_PADRAO = "gpt-5.4-mini";
export const TEMPO_LIMITE_MS = 15_000;

/** O pedaço do SDK que o adaptador usa: nos testes entra um cliente falso, sem rede. */
export type ClienteOpenAI = {
  responses: {
    create(
      corpo: ResponseCreateParamsNonStreaming,
      opcoes?: { timeout?: number; maxRetries?: number },
    ): PromiseLike<{
      model?: string;
      status?: string | null;
      incomplete_details?: { reason?: string | null } | null;
      output_text: string;
      usage?: { input_tokens: number; output_tokens: number } | null;
    }>;
  };
};
