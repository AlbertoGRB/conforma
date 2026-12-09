import { describe, expect, it, vi } from "vitest";

const banco = vi.hoisted(() => ({
  admin: vi.fn(),
  sessao: vi.fn(),
}));
vi.mock("./admin", () => ({ clienteAdmin: banco.admin }));
vi.mock("./servidor", () => ({ clienteDoServidor: banco.sessao }));

import { criarContaPeloBanco } from "./conta";

describe("criarContaPeloBanco", () => {
  it("lê a situação com a service_role: rota pública (link de envio, e-mail) não tem sessão", async () => {
    banco.admin.mockReturnValue({ rpc: async () => ({ data: "teste", error: null }) });
    banco.sessao.mockRejectedValue(new Error("sem sessão"));

    expect(await criarContaPeloBanco().situacao("e-1")).toBe("teste");
    expect(banco.sessao).not.toHaveBeenCalled();
  });
});
