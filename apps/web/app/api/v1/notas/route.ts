import { definirRota } from "@/server/definir-rota";
import { listarNotas } from "@/server/analise/servico";
import { listarNotasConsulta } from "@/shared/contratos/v1-analise";

export const GET = definirRota(
  { limite: "leitura", consulta: listarNotasConsulta },
  async ({ ctx, consulta }) => listarNotas(ctx, consulta),
);
