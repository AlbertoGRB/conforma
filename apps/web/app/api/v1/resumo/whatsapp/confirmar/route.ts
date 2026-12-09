import { definirRota } from "@/server/definir-rota";
import { ok } from "@/server/respostas";
import { confirmarTelefoneDoResumo } from "@/server/resumo/servico";
import { confirmarTelefoneDoResumoEntrada } from "@/shared/contratos/v1-resumo";

export const POST = definirRota(
  { limite: "escrita", corpo: confirmarTelefoneDoResumoEntrada },
  async ({ ctx, corpo }) => ok(await confirmarTelefoneDoResumo(ctx, corpo.codigo)),
);
