import { definirRota } from "@/server/definir-rota";
import { criarLote, listarLotes } from "@/server/entrada/lotes";
import { criado, lista } from "@/server/respostas";
import { criarLoteEntrada, listarLotesConsulta } from "@/shared/contratos/v1-entrada";

export const GET = definirRota(
  { limite: "leitura", consulta: listarLotesConsulta },
  async ({ ctx, consulta }) => {
    const { lotes, paginacao } = await listarLotes(ctx, consulta);
    return lista(lotes, paginacao);
  },
);

export const POST = definirRota(
  { papeis: ["dono", "analista"], limite: ["escrita", "lote"], corpo: criarLoteEntrada },
  async ({ ctx, corpo }) => criado(await criarLote(ctx, corpo)),
);
