import { definirRota } from "@/server/definir-rota";
import { listarExportacoes, pedirExportacao } from "@/server/exportacao/servico";
import { aceito, ok } from "@/server/respostas";
import {
  listarExportacoesConsulta,
  pedirExportacaoEntrada,
} from "@/shared/contratos/v1-exportacao";

// Exportação liberada com a conta em só leitura ou cancelada: nenhuma rota aqui exige conta ativa.
export const GET = definirRota(
  { papeis: ["dono"], limite: "leitura", consulta: listarExportacoesConsulta },
  async () => ok(await listarExportacoes()),
);

export const POST = definirRota(
  {
    papeis: ["dono"],
    limite: ["escrita", "exportacao_criar"],
    corpo: pedirExportacaoEntrada,
    exigeContaAtiva: false,
  },
  async ({ ctx }) => {
    const { exportacao, criada } = await pedirExportacao(ctx);
    return criada ? aceito(exportacao) : ok(exportacao);
  },
);
