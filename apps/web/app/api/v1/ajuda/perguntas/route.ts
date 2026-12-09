import { perguntarAoAssistente } from "@/server/ajuda/servico";
import { definirRota } from "@/server/definir-rota";
import { ok } from "@/server/respostas";
import { perguntarEntrada } from "@/shared/contratos/v1-ajuda";

// Pergunta não altera dado: conta suspensa também tira dúvida.
export const POST = definirRota(
  { limite: "ajuda", corpo: perguntarEntrada, exigeContaAtiva: false },
  async ({ ctx, corpo }) => ok(await perguntarAoAssistente(ctx, corpo)),
);
