import { definirRota } from "@/server/definir-rota";
import { listarFaltando } from "@/server/analise/servico";
import { listarFaltandoConsulta } from "@/shared/contratos/v1-analise";

export const GET = definirRota(
  { limite: "leitura", consulta: listarFaltandoConsulta },
  async ({ ctx, consulta }) => listarFaltando(ctx, consulta),
);
