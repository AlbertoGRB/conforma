import { vi } from "vitest";

type Resposta = { status?: number; corpo?: unknown };
type Pedido = {
  metodo: string;
  caminho: string;
  /** Os parâmetros da query string, para rota que responde por página. */
  consulta: URLSearchParams;
  cabecalhos: Headers;
  corpo: unknown;
};
type Rota = Resposta | ((pedido: Pedido) => Resposta);

/**
 * Troca o fetch por um que responde conforme "MÉTODO /caminho" (sem a query string).
 * Rota que não foi combinada vira 404 no envelope, para o teste falhar alto.
 */
export function simularApi(rotas: Record<string, Rota>) {
  const pedidos: Pedido[] = [];
  const simulado = vi.fn(async (entrada: string, init?: RequestInit) => {
    const metodo = init?.method ?? "GET";
    const caminho = String(entrada).split("?")[0]!;
    let corpo: unknown;
    if (typeof init?.body === "string") corpo = JSON.parse(init.body);
    else if (init?.body) corpo = init.body;
    const pedido = {
      metodo,
      caminho,
      consulta: new URLSearchParams(String(entrada).split("?")[1] ?? ""),
      cabecalhos: new Headers(init?.headers),
      corpo,
    };
    pedidos.push(pedido);

    const rota = rotas[`${metodo} ${String(entrada)}`] ?? rotas[`${metodo} ${caminho}`];
    const resposta: Resposta = rota
      ? typeof rota === "function"
        ? rota(pedido)
        : rota
      : {
          status: 404,
          corpo: {
            erro: { codigo: "NAO_ENCONTRADO", mensagem: `Sem rota simulada: ${metodo} ${caminho}` },
          },
        };
    const status = resposta.status ?? 200;
    return new Response(status === 204 ? null : JSON.stringify(resposta.corpo ?? { dados: null }), {
      status,
      headers: { "content-type": "application/json" },
    });
  });
  vi.stubGlobal("fetch", simulado);
  return { pedidos, simulado };
}

export function erroDaApi(
  status: number,
  codigo: string,
  mensagem: string,
  detalhes?: { campo: string; codigo: string }[],
): Resposta {
  return { status, corpo: { erro: { codigo, mensagem, detalhes } } };
}

export function comPaginacao<T>(dados: T[], pagina = 1, porPagina = 20, total = dados.length) {
  const totalDePaginas = Math.max(1, Math.ceil(total / porPagina));
  return {
    dados,
    paginacao: { total, pagina, porPagina, totalDePaginas, temMais: pagina < totalDePaginas },
  };
}
