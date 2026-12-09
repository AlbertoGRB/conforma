import { definirRota } from "@/server/definir-rota";
import { ok, semConteudo } from "@/server/respostas";
import { atualizarWhatsapp, desconectarWhatsapp, obterWhatsapp } from "@/server/whatsapp/servico";
import { atualizarWhatsappEntrada } from "@/shared/contratos/v1-whatsapp";

export const GET = definirRota({ limite: "leitura" }, async ({ ctx }) =>
  ok(await obterWhatsapp(ctx)),
);

export const PATCH = definirRota(
  { papeis: ["dono"], limite: "escrita", corpo: atualizarWhatsappEntrada },
  async ({ ctx, corpo }) => ok(await atualizarWhatsapp(ctx, corpo)),
);

export const DELETE = definirRota({ papeis: ["dono"], limite: "escrita" }, async ({ ctx }) => {
  await desconectarWhatsapp(ctx);
  return semConteudo();
});
