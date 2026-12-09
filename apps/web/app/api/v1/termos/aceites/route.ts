import { definirRota } from "@/server/definir-rota";
import { criado } from "@/server/respostas";
import { registrarAceites } from "@/server/servicos/escritorio";
import { aceitesEntrada } from "@/shared/contratos/v1";

export const POST = definirRota(
  { papeis: ["dono"], limite: "escrita", exigeContaAtiva: false, corpo: aceitesEntrada },
  async ({ ctx, corpo }) => criado(await registrarAceites(ctx, corpo.documentos)),
);
