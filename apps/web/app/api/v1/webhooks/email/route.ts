import { definirRota } from "@/server/definir-rota";
import { receberEmailDeEntrada } from "@/server/entrada/webhook-email";
import { ok } from "@/server/respostas";

const VINTE_E_CINCO_MEGAS = 25 * 1024 * 1024;

export const POST = definirRota(
  { publica: true, webhook: true, limite: "webhook_email", tamanhoMaximo: VINTE_E_CINCO_MEGAS },
  async ({ req, corpoBruto, idRequisicao }) =>
    ok(await receberEmailDeEntrada(req, corpoBruto ?? new Uint8Array(), idRequisicao)),
);
