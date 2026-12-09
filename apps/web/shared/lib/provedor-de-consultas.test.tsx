// @vitest-environment jsdom
import { useQuery } from "@tanstack/react-query";
import { render, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ErroDeApi } from "./chamar-api";
import { ProvedorDeConsultas } from "./provedor-de-consultas";

const navegar = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => navegar, usePathname: () => "/clientes" }));

const semSessao = () => {
  throw new ErroDeApi({ codigo: "SEM_SESSAO", mensagem: "Entre de novo.", status: 401 });
};

function Consulta({ tratar = false }: { tratar?: boolean }) {
  useQuery({
    queryKey: ["x", tratar],
    queryFn: semSessao,
    retry: false,
    ...(tratar ? { meta: { tratarSemSessao: true } } : {}),
  });
  return null;
}

beforeEach(() => navegar.replace.mockReset());

describe("ProvedorDeConsultas", () => {
  it("SEM_SESSAO em qualquer consulta leva para /entrar com o caminho de volta", async () => {
    render(
      <ProvedorDeConsultas>
        <Consulta />
      </ProvedorDeConsultas>,
    );
    await waitFor(() =>
      expect(navegar.replace).toHaveBeenCalledWith("/entrar?proximo=%2Fclientes"),
    );
  });

  it("a consulta que trata a sessão sozinha não dispara o redirecionamento", async () => {
    render(
      <ProvedorDeConsultas>
        <Consulta tratar />
      </ProvedorDeConsultas>,
    );
    await new Promise((r) => setTimeout(r, 50));
    expect(navegar.replace).not.toHaveBeenCalled();
  });
});
