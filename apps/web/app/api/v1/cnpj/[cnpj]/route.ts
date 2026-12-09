import { z } from "zod";
import { definirRota } from "@/server/definir-rota";
import { ok } from "@/server/respostas";
import { consultarCnpj } from "@/server/servicos/clientes";

export const GET = definirRota(
  {
    semEscritorio: true,
    limite: ["leitura", "cnpj"],
    parametros: z.strictObject({ cnpj: z.string().trim().min(14).max(18) }),
  },
  async ({ parametros }) => ok(await consultarCnpj(parametros.cnpj)),
);
