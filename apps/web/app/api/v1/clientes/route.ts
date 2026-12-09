import { definirRota } from "@/server/definir-rota";
import { criado, lista } from "@/server/respostas";
import { criarCliente, listarClientes } from "@/server/servicos/clientes";
import { criarClienteEntrada, listarClientesConsulta } from "@/shared/contratos/v1";

export const GET = definirRota(
  { limite: "leitura", consulta: listarClientesConsulta },
  async ({ ctx, consulta }) => {
    const { clientes, paginacao } = await listarClientes(ctx, consulta);
    return lista(clientes, paginacao);
  },
);

export const POST = definirRota(
  { papeis: ["dono", "analista"], limite: "escrita", corpo: criarClienteEntrada },
  async ({ ctx, corpo }) => criado(await criarCliente(ctx, corpo)),
);
