import { z } from "zod";
import { definirRota } from "@/server/definir-rota";
import { ok } from "@/server/respostas";
import { receberWebhook } from "@/server/whatsapp/webhook";
import { CABECALHO_TOKEN_WHATSAPP } from "@/shared/contratos/v1-whatsapp";

const TAMANHO_MAXIMO = 256 * 1024;

export const POST = definirRota(
  {
    publica: true,
    webhook: true,
    limite: "webhook_whatsapp",
    tamanhoMaximo: TAMANHO_MAXIMO,
    parametros: z.object({ instancia: z.string().regex(/^conforma-[0-9a-f]{16}$/) }),
  },
  async ({ req, parametros, corpoBruto }) => {
    await receberWebhook(
      parametros.instancia,
      req.headers.get(CABECALHO_TOKEN_WHATSAPP),
      corpoBruto ?? new Uint8Array(),
    );
    return ok({});
  },
);
