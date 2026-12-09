import { definirRota } from "@/server/definir-rota";
import { enviarAviso, listarAvisos } from "@/server/aviso/servico";
import { aceito, lista } from "@/server/respostas";
import { enviarAvisoEntrada, listarAvisosConsulta } from "@/shared/contratos/v1-aviso";

export const GET = definirRota(
  { papeis: ["dono", "analista"], limite: "leitura", consulta: listarAvisosConsulta },
  async ({ ctx, consulta }) => {
    const { itens, paginacao } = await listarAvisos(ctx, consulta);
    return lista(itens, paginacao);
  },
);

export const POST = definirRota(
  {
    papeis: ["dono", "analista"],
    limite: ["escrita", "aviso"],
    corpo: enviarAvisoEntrada,
    idempotente: true,
  },
  async ({ ctx, corpo, chaveDeIdempotencia }) =>
    aceito(await enviarAviso(ctx, corpo, chaveDeIdempotencia as string)),
);
