import { z } from "zod";
import { definirRota } from "@/server/definir-rota";
import { apagarRelatorio, editarRecado, obterRelatorio } from "@/server/relatorio/servico";
import { ok } from "@/server/respostas";
import { editarRelatorioEntrada } from "@/shared/contratos/v1-relatorio";

const parametros = z.strictObject({ id: z.uuid() });

export const GET = definirRota(
  { papeis: ["dono", "analista"], limite: "leitura", parametros },
  async ({ parametros: p }) => ok(await obterRelatorio(p.id)),
);

export const PATCH = definirRota(
  { papeis: ["dono", "analista"], limite: "escrita", parametros, corpo: editarRelatorioEntrada },
  async ({ parametros: p, corpo }) => ok(await editarRecado(p.id, corpo.recado)),
);

// Rascunho: dono e analista; relatório gerado: só o dono (a função do banco confere).
export const DELETE = definirRota(
  { papeis: ["dono", "analista"], limite: "escrita", parametros },
  async ({ parametros: p }) => ok(await apagarRelatorio(p.id)),
);
