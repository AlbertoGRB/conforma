import { definirRota } from "@/server/definir-rota";
import { aceito } from "@/server/respostas";
import { pedirCodigoDoResumo } from "@/server/resumo/servico";
import { pedirCodigoDoResumoEntrada } from "@/shared/contratos/v1-resumo";

// Manda o código ao número informado; o número só vale depois de confirmado. 5 pedidos por hora por pessoa.
export const POST = definirRota(
  { limite: "codigo_resumo", corpo: pedirCodigoDoResumoEntrada },
  async ({ ctx, corpo }) => aceito(await pedirCodigoDoResumo(ctx, corpo.telefone)),
);
