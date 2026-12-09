import { definirRota } from "@/server/definir-rota";
import { criarRelatorio, listarRelatorios } from "@/server/relatorio/servico";
import { criado, lista, ok, paginar } from "@/server/respostas";
import { criarRelatorioEntrada, listarRelatoriosConsulta } from "@/shared/contratos/v1-relatorio";

export const GET = definirRota(
  { papeis: ["dono", "analista"], limite: "leitura", consulta: listarRelatoriosConsulta },
  async ({ ctx, consulta }) => {
    const { itens, total } = await listarRelatorios(ctx, consulta);
    return lista(itens, paginar(total, consulta.pagina, consulta.porPagina));
  },
);

export const POST = definirRota(
  {
    papeis: ["dono", "analista"],
    limite: ["escrita", "relatorio_criar"],
    corpo: criarRelatorioEntrada,
  },
  async ({ ctx, corpo }) => {
    const { relatorio, criado: novo } = await criarRelatorio(ctx, corpo);
    return novo ? criado(relatorio) : ok(relatorio);
  },
);
