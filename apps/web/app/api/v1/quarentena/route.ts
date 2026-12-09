import { definirRota } from "@/server/definir-rota";
import { listarQuarentena } from "@/server/entrada/quarentena";
import { lista } from "@/server/respostas";
import { listarQuarentenaConsulta } from "@/shared/contratos/v1-entrada";

export const GET = definirRota(
  { papeis: ["dono", "analista"], limite: "leitura", consulta: listarQuarentenaConsulta },
  async ({ ctx, consulta }) => {
    const { itens, paginacao } = await listarQuarentena(ctx, consulta);
    return lista(itens, paginacao);
  },
);
