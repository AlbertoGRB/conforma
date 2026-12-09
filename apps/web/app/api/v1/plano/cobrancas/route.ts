import { definirRota } from "@/server/definir-rota";
import { listarCobrancas } from "@/server/plano/servico";
import { lista } from "@/server/respostas";
import { listarCobrancasConsulta } from "@/shared/contratos/v1-plano";

export const GET = definirRota(
  { papeis: ["dono"], limite: "leitura", consulta: listarCobrancasConsulta },
  async ({ ctx, consulta }) => {
    const { cobrancas, paginacao } = await listarCobrancas(ctx, consulta);
    return lista(cobrancas, paginacao);
  },
);
