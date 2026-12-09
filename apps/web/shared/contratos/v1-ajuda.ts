/** Contrato congelado da api/v1 do assistente de uso (spec 019). */
import { z } from "zod";
import { TELAS } from "@/shared/manual/tipos";

/* ---------- Entradas ---------- */

export const perguntarEntrada = z.strictObject({
  tela: z.enum(TELAS),
  /** Cliente ou nota aberta na tela; o servidor lê com a sessão da pessoa. */
  recursoId: z.uuid().nullable().optional(),
  competencia: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .nullable()
    .optional(),
  pergunta: z.string().trim().min(2).max(500),
});

/* ---------- Respostas ---------- */

export type RespostaDoAssistente = {
  resposta: string;
  /** "ia": a IA explicou com o que a tela mostra. "manual": resposta pronta do manual. */
  origem: "ia" | "manual";
  /** Por que caiu no manual (sem_chave, desligada, teto_mensal...); null quando veio da IA. */
  motivo: string | null;
  /** A pergunta do manual que respondeu, para a tela mostrar "Resposta para: ...". */
  perguntaPronta: string | null;
};

/* ---------- Rotas ---------- */

export const ROTAS_V1_AJUDA = {
  perguntas: "/api/v1/ajuda/perguntas", // POST perguntarEntrada → RespostaDoAssistente
} as const;
