import { z } from "zod";
import { definirRota } from "@/server/definir-rota";
import { gerarRelatorio } from "@/server/relatorio/servico";
import { aceito } from "@/server/respostas";
import { gerarRelatorioEntrada } from "@/shared/contratos/v1-relatorio";

const parametros = z.strictObject({ id: z.uuid() });

export const POST = definirRota(
  {
    papeis: ["dono", "analista"],
    limite: ["escrita", "relatorio_gerar"],
    parametros,
    corpo: gerarRelatorioEntrada,
  },
  async ({ parametros: p }) => aceito(await gerarRelatorio(p.id)),
);
