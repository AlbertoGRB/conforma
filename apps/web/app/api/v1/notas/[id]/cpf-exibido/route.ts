import { z } from "zod";
import { definirRota } from "@/server/definir-rota";
import { registrarCpfExibido } from "@/server/aviso/servico";
import { semConteudo } from "@/server/respostas";
import { semCorpo } from "@/shared/contratos/v1-aviso";

const parametros = z.strictObject({ id: z.uuid() });

// É leitura com trilha: continua valendo com a conta suspensa.
export const POST = definirRota(
  {
    papeis: ["dono", "analista"],
    limite: "escrita",
    parametros,
    corpo: semCorpo,
    exigeContaAtiva: false,
  },
  async ({ ctx, parametros: p }) => {
    await registrarCpfExibido(ctx, p.id);
    return semConteudo();
  },
);
