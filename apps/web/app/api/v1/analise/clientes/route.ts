import { definirRota } from "@/server/definir-rota";
import { clientesDoResumo } from "@/server/analise/servico";
import { clientesDoResumoConsulta } from "@/shared/contratos/v1-analise";

export const GET = definirRota(
  { limite: "leitura", consulta: clientesDoResumoConsulta },
  async ({ ctx, consulta }) => clientesDoResumo(ctx, consulta),
);
