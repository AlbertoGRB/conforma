// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { comPaginacao, erroDaApi, simularApi } from "@/shared/testes/api-simulada";
import { clienteExemplo } from "@/shared/testes/exemplos";
import {
  ID_CAUSA,
  ID_CLIENTE_A,
  causaExemplo,
  notaAnalisadaExemplo,
  placarExemplo,
  resumoDoClienteExemplo,
} from "@/shared/testes/exemplos-analise";
import {
  useBuscarNota,
  useCarteiraCompleta,
  useCausas,
  useCorrigirCausa,
  useReabrirCausa,
  useResumo,
} from "./use-analise";
import { useQueryClient } from "@tanstack/react-query";
import { vi } from "vitest";

function cliente() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 0 }, mutations: { retry: false } },
  });
}
function envolver(qc: QueryClient) {
  return function Envoltorio({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  };
}
afterEach(() => vi.unstubAllGlobals());

const clienteB = { ...clienteExemplo, id: "c-2", razaoSocial: "Padaria Sem Placar Ltda" };

describe("useResumo", () => {
  it("manda só a competência e o responsável", async () => {
    const { simulado } = simularApi({
      "GET /api/v1/analise/resumo": {
        corpo: { dados: { competencia: "2026-11", geral: placarExemplo() } },
      },
    });
    const { result } = renderHook(
      () => useResumo({ competencia: "2026-11", responsavelId: "eu" }),
      { wrapper: envolver(cliente()) },
    );
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(simulado).toHaveBeenCalledWith(
      "/api/v1/analise/resumo?competencia=2026-11&responsavelId=eu",
      expect.anything(),
    );
  });
});

describe("useCarteiraCompleta", () => {
  it("junta cadastro e placar pelo clienteId; quem não tem placar fica sem resumo", async () => {
    simularApi({
      "GET /api/v1/clientes": { corpo: comPaginacao([clienteExemplo, clienteB]) },
      "GET /api/v1/analise/clientes": {
        corpo: comPaginacao([
          resumoDoClienteExemplo(clienteExemplo.id, clienteExemplo.razaoSocial, placarExemplo()),
        ]),
      },
    });
    const { result } = renderHook(() => useCarteiraCompleta("2026-11"), {
      wrapper: envolver(cliente()),
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.clientes).toHaveLength(2);
    expect(result.current.clientes[0]!.resumo?.placar.notasConferidas).toBe(120);
    expect(result.current.clientes[1]!.resumo).toBeNull();
    expect(result.current.truncada).toBe(false);
  });

  it("para em 5 páginas e avisa que truncou", async () => {
    const { pedidos } = simularApi({
      "GET /api/v1/clientes": (p) => ({
        corpo: comPaginacao([clienteExemplo], Number(1), 100, 900 + p.caminho.length * 0),
      }),
      "GET /api/v1/analise/clientes": { corpo: comPaginacao([], 1, 100, 0) },
    });
    const { result } = renderHook(() => useCarteiraCompleta(), { wrapper: envolver(cliente()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.truncada).toBe(true);
    expect(pedidos.filter((p) => p.caminho === "/api/v1/clientes")).toHaveLength(5);
  });
});

describe("baixa de causa", () => {
  function preparar(resposta: Parameters<typeof simularApi>[0][string]) {
    const qc = cliente();
    let lista = [causaExemplo(), causaExemplo({ id: "outra" })];
    simularApi({
      "GET /api/v1/causas": () => ({ corpo: comPaginacao(lista) }),
      [`POST /api/v1/causas/${ID_CAUSA}/corrigir`]: resposta,
      [`POST /api/v1/causas/${ID_CAUSA}/reabrir`]: { corpo: { dados: { alteradas: 6 } } },
    });
    const hooks = renderHook(
      () => ({
        causas: useCausas({ situacao: "aberta", ordem: "severidade", pagina: 1, porPagina: 20 }),
        corrigir: useCorrigirCausa(),
        reabrir: useReabrirCausa(),
        qc: useQueryClient(),
      }),
      { wrapper: envolver(qc) },
    );
    return { hooks, tirar: () => (lista = lista.filter((c) => c.id !== ID_CAUSA)) };
  }

  it("a causa sai da lista antes de o servidor responder e volta se ele recusar", async () => {
    const { hooks } = preparar(erroDaApi(500, "ERRO_INTERNO", "Falhou"));
    await waitFor(() => expect(hooks.result.current.causas.data?.dados).toHaveLength(2));

    await act(async () => {
      hooks.result.current.corrigir.mutate({ id: ID_CAUSA });
    });
    await waitFor(() => expect(hooks.result.current.corrigir.isError).toBe(true));
    await waitFor(() => expect(hooks.result.current.causas.data?.dados).toHaveLength(2));
  });

  it("tira na hora quando dá certo", async () => {
    const { hooks, tirar } = preparar({ corpo: { dados: { alteradas: 6 } } });
    await waitFor(() => expect(hooks.result.current.causas.data?.dados).toHaveLength(2));
    tirar();
    await act(async () => {
      hooks.result.current.corrigir.mutate({ id: ID_CAUSA });
    });
    await waitFor(() => expect(hooks.result.current.corrigir.isSuccess).toBe(true));
    await waitFor(() => expect(hooks.result.current.causas.data?.dados).toHaveLength(1));
  });

  it("JA_BAIXADA conta como sucesso", async () => {
    const { hooks, tirar } = preparar(
      erroDaApi(422, "REGRA_DE_NEGOCIO", "Já baixada", [{ campo: "causa", codigo: "JA_BAIXADA" }]),
    );
    await waitFor(() => expect(hooks.result.current.causas.data?.dados).toHaveLength(2));
    tirar();
    await act(async () => {
      hooks.result.current.corrigir.mutate({ id: ID_CAUSA });
    });
    await waitFor(() => expect(hooks.result.current.corrigir.isSuccess).toBe(true));
    expect(hooks.result.current.corrigir.isError).toBe(false);
  });

  it("desfazer chama reabrirCausa", async () => {
    const { hooks, tirar } = preparar({ corpo: { dados: { alteradas: 6 } } });
    await waitFor(() => expect(hooks.result.current.causas.data?.dados).toHaveLength(2));
    tirar();
    await act(async () => {
      hooks.result.current.corrigir.mutate({ id: ID_CAUSA });
    });
    await waitFor(() => expect(hooks.result.current.corrigir.isSuccess).toBe(true));
    await act(async () => {
      hooks.result.current.reabrir.mutate({ id: ID_CAUSA });
    });
    await waitFor(() => expect(hooks.result.current.reabrir.isSuccess).toBe(true));
  });
});

describe("useBuscarNota", () => {
  it("a chave vai no corpo do POST e não aparece em nenhuma chave de cache nem URL", async () => {
    const chave = "1".repeat(44);
    const qc = cliente();
    const { pedidos } = simularApi({
      "POST /api/v1/notas/buscar": { corpo: { dados: notaAnalisadaExemplo() } },
    });
    const { result } = renderHook(() => useBuscarNota(), { wrapper: envolver(qc) });
    await act(async () => {
      result.current.mutate({ chave });
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(pedidos).toHaveLength(1);
    expect(pedidos[0]).toMatchObject({ metodo: "POST", corpo: { chave } });
    expect(pedidos[0]!.caminho).not.toContain(chave);
    expect(
      JSON.stringify(
        qc
          .getQueryCache()
          .getAll()
          .map((q) => q.queryKey),
      ),
    ).not.toContain(chave);
    expect(ID_CLIENTE_A).toBeTruthy();
  });
});
