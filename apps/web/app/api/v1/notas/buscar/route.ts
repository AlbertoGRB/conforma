import { definirRota } from "@/server/definir-rota";
import { buscarNota } from "@/server/analise/servico";
import { ok } from "@/server/respostas";
import { buscarNotaEntrada } from "@/shared/contratos/v1-analise";

/** POST porque a chave de acesso não pode ir em query string. É leitura, então vale também com a conta suspensa. */
export const POST = definirRota(
  { limite: "busca_de_nota", corpo: buscarNotaEntrada, exigeContaAtiva: false },
  async ({ ctx, corpo }) => ok(await buscarNota(ctx, corpo)),
);
