import { definirRota } from "@/server/definir-rota";
import { resumo } from "@/server/analise/servico";
import { ok } from "@/server/respostas";
import { resumoConsulta } from "@/shared/contratos/v1-analise";

export const GET = definirRota(
  { limite: "leitura", consulta: resumoConsulta },
  async ({ ctx, consulta }) => ok(await resumo(ctx, consulta)),
);
