import { definirRota } from "@/server/definir-rota";
import { aceito } from "@/server/respostas";
import { conectarWhatsapp } from "@/server/whatsapp/servico";
import { conectarWhatsappEntrada } from "@/shared/contratos/v1-whatsapp";

export const POST = definirRota(
  { papeis: ["dono"], limite: "escrita", corpo: conectarWhatsappEntrada },
  async ({ ctx }) => aceito(await conectarWhatsapp(ctx)),
);
