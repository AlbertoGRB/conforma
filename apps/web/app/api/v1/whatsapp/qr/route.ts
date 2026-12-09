import { definirRota } from "@/server/definir-rota";
import { ok } from "@/server/respostas";
import { qrDoWhatsapp } from "@/server/whatsapp/servico";

export const GET = definirRota({ papeis: ["dono"], limite: "leitura" }, async ({ ctx }) =>
  ok(await qrDoWhatsapp(ctx)),
);
