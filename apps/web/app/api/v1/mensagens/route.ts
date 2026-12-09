import { definirRota } from "@/server/definir-rota";
import { lista } from "@/server/respostas";
import { listarMensagens } from "@/server/whatsapp/servico";
import { listarMensagensConsulta } from "@/shared/contratos/v1-whatsapp";

export const GET = definirRota(
  { papeis: ["dono", "analista"], limite: "leitura", consulta: listarMensagensConsulta },
  async ({ ctx, consulta }) => {
    const { mensagens, paginacao } = await listarMensagens(ctx, consulta);
    return lista(mensagens, paginacao);
  },
);
