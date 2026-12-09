import { definirRota } from "@/server/definir-rota";
import { ok } from "@/server/respostas";
import { consultarConvite } from "@/server/servicos/equipe";
import { consultarConviteEntrada } from "@/shared/contratos/v1";

// POST e não GET: o token vai no corpo e nunca aparece em URL de log.
export const POST = definirRota(
  { publica: true, limite: "consultar_convite", corpo: consultarConviteEntrada },
  async ({ corpo }) => ok(await consultarConvite(corpo.token)),
);
