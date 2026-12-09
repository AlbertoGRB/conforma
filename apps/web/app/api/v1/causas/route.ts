import { definirRota } from "@/server/definir-rota";
import { listarCausas } from "@/server/analise/servico";
import { listarCausasConsulta } from "@/shared/contratos/v1-analise";

export const GET = definirRota(
  { limite: "leitura", consulta: listarCausasConsulta },
  async ({ ctx, consulta }) => listarCausas(ctx, consulta),
);
