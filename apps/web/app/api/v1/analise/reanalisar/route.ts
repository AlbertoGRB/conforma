import { definirRota } from "@/server/definir-rota";
import { reanalisar } from "@/server/analise/servico";
import { aceito } from "@/server/respostas";
import { reanalisarEntrada } from "@/shared/contratos/v1-analise";

export const POST = definirRota(
  { papeis: ["dono", "analista"], limite: ["escrita", "reanalise"], corpo: reanalisarEntrada },
  async ({ ctx, corpo, idRequisicao }) => aceito(await reanalisar(ctx, corpo, idRequisicao)),
);
