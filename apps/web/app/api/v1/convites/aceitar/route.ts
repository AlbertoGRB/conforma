import { definirRota } from "@/server/definir-rota";
import { ok } from "@/server/respostas";
import { aceitarConvite } from "@/server/servicos/equipe";
import { aceitarConviteEntrada } from "@/shared/contratos/v1";

export const POST = definirRota(
  {
    semEscritorio: true,
    limite: ["escrita", "aceitar_convite"],
    corpo: aceitarConviteEntrada,
  },
  async ({ corpo }) => ok(await aceitarConvite(corpo.token)),
);
