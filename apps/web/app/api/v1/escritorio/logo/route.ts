import { definirRota } from "@/server/definir-rota";
import { ok } from "@/server/respostas";
import { enviarLogo } from "@/server/servicos/escritorio";

// 1 MB do arquivo mais o envelope do multipart.
const LIMITE_DO_CORPO = 1024 * 1024 + 16 * 1024;

export const PUT = definirRota(
  { papeis: ["dono"], limite: "escrita", multipart: true, tamanhoMaximo: LIMITE_DO_CORPO },
  async ({ ctx, formulario }) => ok(await enviarLogo(ctx, formulario)),
);
