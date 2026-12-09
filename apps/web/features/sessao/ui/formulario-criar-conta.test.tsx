// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { erroDaApi, simularApi } from "@/shared/testes/api-simulada";
import { renderizarComConsultas } from "@/shared/testes/renderizar";
import { FormularioCriarConta } from "./formulario-criar-conta";

const navegar = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => navegar }));

const verificacao = vi.hoisted(() => ({ token: "token-de-teste" as string | null }));
vi.mock("@/shared/ui/turnstile", async () => {
  const { useEffect } = await import("react");
  return {
    Turnstile: ({ aoMudar }: { aoMudar: (token: string | null) => void }) => {
      useEffect(() => aoMudar(verificacao.token), [aoMudar]);
      return null;
    },
  };
});

beforeEach(() => {
  navegar.push.mockReset();
  verificacao.token = "token-de-teste";
});
afterEach(() => vi.unstubAllGlobals());

async function preencher(usuario: ReturnType<typeof userEvent.setup>) {
  await usuario.type(screen.getByLabelText("Seu nome"), "Marina Alves");
  await usuario.type(screen.getByLabelText("E-mail"), "marina@aurora.test");
  await usuario.type(screen.getByLabelText("Senha"), "uma-senha-longa-1");
}

describe("FormularioCriarConta", () => {
  it("envia com o token do Turnstile e vai para a tela de confirmação", async () => {
    const { pedidos } = simularApi({
      "POST /api/v1/publico/contas": { status: 201, corpo: { dados: { confirmarEmail: true } } },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<FormularioCriarConta />);

    await preencher(usuario);
    await usuario.click(screen.getByRole("button", { name: "Criar conta" }));

    await waitFor(() =>
      expect(navegar.push).toHaveBeenCalledWith("/confira-seu-email?motivo=conta"),
    );
    expect(pedidos[0]?.corpo).toEqual({
      nome: "Marina Alves",
      email: "marina@aurora.test",
      senha: "uma-senha-longa-1",
      tokenTurnstile: "token-de-teste",
    });
  });

  it("sem confirmação por e-mail, vai direto para as boas-vindas", async () => {
    simularApi({
      "POST /api/v1/publico/contas": { status: 201, corpo: { dados: { confirmarEmail: false } } },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<FormularioCriarConta />);

    await preencher(usuario);
    await usuario.click(screen.getByRole("button", { name: "Criar conta" }));

    await waitFor(() => expect(navegar.push).toHaveBeenCalledWith("/boas-vindas"));
  });

  it("mostra o erro do envelope no campo certo", async () => {
    simularApi({
      "POST /api/v1/publico/contas": erroDaApi(400, "VALIDACAO", "Confira os campos.", [
        { campo: "email", codigo: "invalid_format" },
      ]),
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<FormularioCriarConta />);

    await preencher(usuario);
    await usuario.click(screen.getByRole("button", { name: "Criar conta" }));

    const mensagem = await screen.findByText("Esse e-mail não parece certo.");
    expect(screen.getByLabelText("E-mail")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("E-mail").getAttribute("aria-describedby")).toContain(mensagem.id);
    expect(navegar.push).not.toHaveBeenCalled();
  });

  it("LIMITE mostra o aviso de muitas tentativas", async () => {
    simularApi({ "POST /api/v1/publico/contas": erroDaApi(429, "LIMITE", "Limite.") });
    const usuario = userEvent.setup();
    renderizarComConsultas(<FormularioCriarConta />);

    await preencher(usuario);
    await usuario.click(screen.getByRole("button", { name: "Criar conta" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Muitas tentativas, tente de novo em instantes.",
    );
  });

  it("não envia sem a verificação anti-robô", async () => {
    verificacao.token = null;
    const { pedidos } = simularApi({});
    const usuario = userEvent.setup();
    renderizarComConsultas(<FormularioCriarConta />);

    await preencher(usuario);
    await usuario.click(screen.getByRole("button", { name: "Criar conta" }));

    expect(await screen.findByText("Confirme que você não é um robô.")).toBeInTheDocument();
    expect(pedidos).toHaveLength(0);
  });

  it("recusa senha curta sem chamar a API", async () => {
    const { pedidos } = simularApi({});
    const usuario = userEvent.setup();
    renderizarComConsultas(<FormularioCriarConta />);

    await usuario.type(screen.getByLabelText("Seu nome"), "Marina Alves");
    await usuario.type(screen.getByLabelText("E-mail"), "marina@aurora.test");
    await usuario.type(screen.getByLabelText("Senha"), "curta");
    await usuario.click(screen.getByRole("button", { name: "Criar conta" }));

    expect(await screen.findByText("Esse valor é curto demais.")).toBeInTheDocument();
    expect(pedidos).toHaveLength(0);
  });
});
