import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Contexto } from "../portas";
import { lista, paginar } from "../respostas";

vi.mock("../analise/servico", () => ({
  placarDoCliente: vi.fn(),
  listarCausas: vi.fn(),
  listarFaltando: vi.fn(),
  listarNotas: vi.fn(),
  catalogo: vi.fn(),
}));

const analise = await import("../analise/servico");
const { criarFonteDaAnalise } = await import("./fonte-da-analise");

const CTX = { usuarioId: "u" } as unknown as Contexto;
const CLIENTE = "00000000-0000-4000-8000-000000000001";

let rede: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  rede = vi.spyOn(globalThis, "fetch");
});
afterEach(() => {
  vi.clearAllMocks();
  rede.mockRestore();
});

/** Páginas de 100 itens, como a 004 devolveria, até `total`. */
function paginas(total: number) {
  return async (_ctx: Contexto, c: { pagina: number; porPagina: number }) => {
    const inicio = (c.pagina - 1) * c.porPagina;
    const itens = Array.from(
      { length: Math.max(0, Math.min(c.porPagina, total - inicio)) },
      (_, i) => ({
        id: String(inicio + i),
      }),
    );
    return lista(itens, paginar(total, c.pagina, c.porPagina));
  };
}

describe("fonte da análise no mesmo processo", () => {
  it("o placar vem do serviço da 004, sem chamar a rede", async () => {
    vi.mocked(analise.placarDoCliente).mockResolvedValue({ clienteId: CLIENTE } as never);
    const r = await criarFonteDaAnalise().placar(CTX, CLIENTE, "2026-10");
    expect(r).toEqual({ clienteId: CLIENTE });
    expect(analise.placarDoCliente).toHaveBeenCalledWith(CTX, CLIENTE, { competencia: "2026-10" });
    expect(rede).not.toHaveBeenCalled();
  });

  it("causas abertas percorrem as páginas, por severidade", async () => {
    vi.mocked(analise.listarCausas).mockImplementation(paginas(250) as never);
    const r = await criarFonteDaAnalise().causasAbertas(CTX, CLIENTE, "2026-10");
    expect(r).toHaveLength(250);
    expect(analise.listarCausas).toHaveBeenCalledTimes(3);
    expect(analise.listarCausas).toHaveBeenCalledWith(CTX, {
      clienteId: CLIENTE,
      competencia: "2026-10",
      situacao: "aberta",
      ordem: "severidade",
      pagina: 1,
      porPagina: 100,
    });
  });

  it("notas com pendência param no limite e contam o total", async () => {
    vi.mocked(analise.listarNotas).mockImplementation(paginas(340) as never);
    const r = await criarFonteDaAnalise().notasComPendencia(CTX, CLIENTE, "2026-10", 150);
    expect(r.itens).toHaveLength(150);
    expect(r.total).toBe(340);
    expect(analise.listarNotas).toHaveBeenCalledTimes(2);
    expect(vi.mocked(analise.listarNotas).mock.calls[0]?.[1]).toMatchObject({
      comPendenciaAberta: "sim",
    });
  });

  it("faltando só as abertas; catálogo traz a versão das regras", async () => {
    vi.mocked(analise.listarFaltando).mockImplementation(paginas(3) as never);
    vi.mocked(analise.catalogo).mockReturnValue({ versaoRegras: "r1" } as never);
    const fonte = criarFonteDaAnalise();
    expect(await fonte.faltando(CTX, CLIENTE)).toHaveLength(3);
    expect(vi.mocked(analise.listarFaltando).mock.calls[0]?.[1]).toMatchObject({
      clienteId: CLIENTE,
      situacao: "aberta",
    });
    expect(await fonte.catalogo(CTX)).toEqual({ versaoRegras: "r1" });
    expect(rede).not.toHaveBeenCalled();
  });
});
