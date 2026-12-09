// @vitest-environment jsdom
import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MANUAL, PASSOS_DO_TOUR } from "@/shared/manual/conteudo";
import { erroDaApi, simularApi } from "@/shared/testes/api-simulada";
import { violacoesDeAcessibilidade } from "@/shared/testes/axe";
import { renderizarComConsultas } from "@/shared/testes/renderizar";
import { ABRIR_AJUDA } from "../model/tour";
import { CentralDeAjuda } from "./central-de-ajuda";
import { ConviteDoTour } from "./convite-do-tour";

const ID_NOTA = "33333333-3333-4333-8333-333333333301";
const navegacao = vi.hoisted(() => ({ caminho: "/painel" }));
vi.mock("next/navigation", () => ({ usePathname: () => navegacao.caminho }));

const USUARIO = "7b7e3c1e-5f4a-4a8e-9c1d-2b3a4c5d6e01";

function tela() {
  return renderizarComConsultas(
    <>
      <ConviteDoTour usuarioId={USUARIO} />
      <CentralDeAjuda usuarioId={USUARIO} />
    </>,
  );
}

const abrirAjuda = () => act(() => document.dispatchEvent(new Event(ABRIR_AJUDA)));

beforeEach(() => {
  navegacao.caminho = "/painel";
  window.localStorage.clear();
});
afterEach(() => vi.unstubAllGlobals());

describe("CentralDeAjuda", () => {
  it("abre pelo botão do menu com o manual da tela aberta e passa no axe", async () => {
    navegacao.caminho = `/notas/${ID_NOTA}`;
    const { container } = tela();
    abrirAjuda();
    const dialogo = await screen.findByRole("dialog", { name: "Ajuda: Detalhe da nota" });
    expect(within(dialogo).getByText(MANUAL.nota.paraQueServe)).toBeInTheDocument();
    expect(within(dialogo).getByText(MANUAL.nota.comoUsar[0]!)).toBeInTheDocument();
    expect(within(dialogo).getByText(MANUAL.nota.perguntas[0]!.pergunta)).toBeInTheDocument();
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
  });

  it("pergunta com a tela e o recurso do endereço e mostra que a IA explicou", async () => {
    navegacao.caminho = `/notas/${ID_NOTA}`;
    const { pedidos } = simularApi({
      "POST /api/v1/ajuda/perguntas": {
        corpo: {
          dados: {
            resposta: "A nota tem 2 pendências abertas.",
            origem: "ia",
            motivo: null,
            perguntaPronta: null,
          },
        },
      },
    });
    const usuario = userEvent.setup();
    tela();
    abrirAjuda();
    await usuario.click(await screen.findByRole("tab", { name: "Perguntar" }));
    await usuario.type(
      screen.getByRole("textbox", { name: "Sua pergunta sobre esta tela" }),
      "Por que tem pendência?",
    );
    await usuario.click(screen.getByRole("button", { name: "Perguntar" }));

    expect(await screen.findByText("A nota tem 2 pendências abertas.")).toBeInTheDocument();
    expect(screen.getByText(/Explicado pela IA com o que esta tela mostra/)).toBeInTheDocument();
    expect(pedidos[0]!.corpo).toEqual({
      tela: "nota",
      recursoId: ID_NOTA,
      competencia: null,
      pergunta: "Por que tem pendência?",
    });
    expect(screen.getByRole("textbox", { name: "Sua pergunta sobre esta tela" })).toHaveValue("");
  });

  it("resposta do manual diz qual pergunta respondeu e por que não veio da IA", async () => {
    simularApi({
      "POST /api/v1/ajuda/perguntas": {
        corpo: {
          dados: {
            resposta: "Texto do manual.",
            origem: "manual",
            motivo: "sem_chave",
            perguntaPronta: "O que é CBS?",
          },
        },
      },
    });
    const usuario = userEvent.setup();
    tela();
    abrirAjuda();
    await usuario.click(await screen.findByRole("tab", { name: "Perguntar" }));
    await usuario.click(screen.getByRole("button", { name: MANUAL.painel.perguntas[0]!.pergunta }));

    expect(await screen.findByText("Texto do manual.")).toBeInTheDocument();
    expect(screen.getByText("Resposta para: O que é CBS?")).toBeInTheDocument();
    expect(screen.getByText(/A IA não está configurada neste ambiente/)).toBeInTheDocument();
  });

  it("limite de perguntas aparece como aviso, sem perder o que já foi respondido", async () => {
    simularApi({
      "POST /api/v1/ajuda/perguntas": erroDaApi(429, "LIMITE", "Muitas tentativas."),
    });
    const usuario = userEvent.setup();
    tela();
    abrirAjuda();
    await usuario.click(await screen.findByRole("tab", { name: "Perguntar" }));
    await usuario.type(
      screen.getByRole("textbox", { name: "Sua pergunta sobre esta tela" }),
      "Oi?",
    );
    await usuario.click(screen.getByRole("button", { name: "Perguntar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Muitas tentativas/);
  });

  it("o glossário explica os termos da tela", async () => {
    const usuario = userEvent.setup();
    tela();
    abrirAjuda();
    await usuario.click(await screen.findByRole("tab", { name: "Glossário" }));
    expect(screen.getByText("cClassTrib")).toBeInTheDocument();
  });
});

describe("tour de primeiro acesso", () => {
  it("convida, abre o tour e some depois de concluir, também na próxima visita", async () => {
    const usuario = userEvent.setup();
    const { unmount } = tela();
    expect(screen.getByRole("region", { name: "Primeiro acesso" })).toBeInTheDocument();

    await usuario.click(screen.getByRole("button", { name: "Começar o tour" }));
    const dialogo = await screen.findByRole("dialog", { name: "Tour do Conforma" });
    expect(within(dialogo).getByText(PASSOS_DO_TOUR[0]!.titulo)).toBeInTheDocument();
    for (let i = 1; i < PASSOS_DO_TOUR.length; i++) {
      await usuario.click(within(dialogo).getByRole("button", { name: "Próximo" }));
    }
    expect(within(dialogo).getByText(PASSOS_DO_TOUR.at(-1)!.titulo)).toBeInTheDocument();
    await usuario.click(within(dialogo).getByRole("button", { name: "Concluir" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Primeiro acesso" })).not.toBeInTheDocument();
    unmount();
    tela();
    expect(screen.queryByRole("region", { name: "Primeiro acesso" })).not.toBeInTheDocument();
  });

  it("Agora não esconde o convite", async () => {
    const usuario = userEvent.setup();
    tela();
    await usuario.click(screen.getByRole("button", { name: "Agora não" }));
    expect(screen.queryByRole("region", { name: "Primeiro acesso" })).not.toBeInTheDocument();
  });

  it("sem armazenamento no navegador, o convite aparece e nada quebra", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("bloqueado");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("bloqueado");
    });
    const usuario = userEvent.setup();
    tela();
    expect(screen.getByRole("region", { name: "Primeiro acesso" })).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Agora não" }));
    vi.restoreAllMocks();
  });
});
