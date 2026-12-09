import { z } from "zod";
import { definirRota } from "@/server/definir-rota";
import { urlDoXml } from "@/server/entrada/links";
import { ok } from "@/server/respostas";

const parametros = z.strictObject({ id: z.uuid() });

export const GET = definirRota(
  { papeis: ["dono", "analista"], limite: "leitura", parametros },
  async ({ parametros: p }) => ok(await urlDoXml(p.id)),
);
