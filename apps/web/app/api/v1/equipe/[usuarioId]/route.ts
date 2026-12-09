import { z } from "zod";
import { definirRota } from "@/server/definir-rota";
import { ok, semConteudo } from "@/server/respostas";
import { mudarPapel, removerMembro } from "@/server/servicos/equipe";
import { mudarPapelEntrada } from "@/shared/contratos/v1";

const parametros = z.strictObject({ usuarioId: z.uuid() });

export const PATCH = definirRota(
  { papeis: ["dono"], limite: "escrita", corpo: mudarPapelEntrada, parametros },
  async ({ ctx, corpo, parametros: p }) => ok(await mudarPapel(ctx, p.usuarioId, corpo.papel)),
);

export const DELETE = definirRota(
  { papeis: ["dono"], limite: "escrita", parametros },
  async ({ ctx, parametros: p }) => {
    await removerMembro(ctx, p.usuarioId);
    return semConteudo();
  },
);
