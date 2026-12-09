import { z } from "zod";
import { definirRota } from "@/server/definir-rota";
import { redirecionar } from "@/server/respostas";
import { destinoDoCallback } from "@/server/servicos/acesso";

// O Supabase pode acrescentar outros parametros ao link (por exemplo, o motivo de um link vencido).
const consulta = z.looseObject({
  code: z.string().min(1).max(512).optional(),
  tipo: z.enum(["confirmacao", "recuperacao"]).default("confirmacao"),
});

export const GET = definirRota(
  { publica: true, limite: "callback_auth", consulta },
  async ({ consulta: c }) => {
    if (!c.code) return redirecionar(await destinoDoCallback(null, c.tipo));
    return redirecionar(await destinoDoCallback(c.code, c.tipo));
  },
);
