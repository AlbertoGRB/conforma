import { definirRota } from "@/server/definir-rota";
import { aceito } from "@/server/respostas";
import { enviarTesteWhatsapp } from "@/server/whatsapp/servico";
import { testeWhatsappEntrada } from "@/shared/contratos/v1-whatsapp";

export const POST = definirRota(
  { papeis: ["dono"], limite: "escrita", corpo: testeWhatsappEntrada },
  async ({ ctx, corpo }) => {
    await enviarTesteWhatsapp(ctx, corpo.telefone);
    return aceito({});
  },
);
