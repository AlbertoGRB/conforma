// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PreferenciaDoResumo, ResumoDeHoje } from "@/shared/contratos/v1-resumo";
import { erroDaApi, simularApi } from "@/shared/testes/api-simulada";
import { violacoesDeAcessibilidade } from "@/shared/testes/axe";
import { renderizarComConsultas } from "@/shared/testes/renderizar";
import { PreferenciasDoResumo } from "./preferencias-do-resumo";
import { TelaDoDescadastro } from "./tela-do-descadastro";
import { TelaDoResumo } from "./tela-do-resumo";

afterEach(() => vi.unstubAllGlobals());

const resumo = (extra: Partial<ResumoDeHoje> = {}): ResumoDeHoje => ({
  dia: "2026-12-03",
  papel: "analista",
  vazio: false,
  lista: [
    { rotulo: "Pendências novas: 2 para corrigir", href: "/pendencias?responsavel=eu" },
    { rotulo: "Notas faltando: 3", href: "/pendencias?aba=faltando" },
  ],
  texto: {
    texto: "Bom dia! Hoje há dois ajustes para corrigir.",
    origem: "ia",
    criadoEm: "2026-12-03T10:31:00.000Z",
  },
  ...extra,
});

const preferencia = (extra: Partial<PreferenciaDoResumo> = {}): PreferenciaDoResumo => ({
  emailLigado: true,
  whatsappTelefone: null,
  whatsappAceitoEm: null,
  whatsappDoEscritorioConectado: true,
  ...extra,
});

describe("TelaDoResumo", () => {
  it("mostra o texto de hoje e a lista com um link para cada fila", async () => {
    simularApi({ "GET /api/v1/resumo": { corpo: { dados: resumo() } } });
    const { container } = renderizarComConsultas(<TelaDoResumo />);

    expect(await screen.findByText("Bom dia! Hoje há dois ajustes para corrigir.")).toBeVisible();
    expect(screen.getByText(/3 de dezembro/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pendências novas: 2 para corrigir" })).toHaveAttribute(
      "href",
      "/pendencias?responsavel=eu",
    );
    expect(screen.getByRole("link", { name: "Notas faltando: 3" })).toHaveAttribute(
      "href",
      "/pendencias?aba=faltando",
    );
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
  });

  it("sem texto ainda, mostra só a lista e explica quando o texto chega", async () => {
    simularApi({ "GET /api/v1/resumo": { corpo: { dados: resumo({ texto: null }) } } });
    renderizarComConsultas(<TelaDoResumo />);
    expect(await screen.findByText(/O texto do dia chega junto com o e-mail/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Notas faltando: 3" })).toBeInTheDocument();
  });

  it("texto do modelo padrão avisa que não foi a IA", async () => {
    simularApi({
      "GET /api/v1/resumo": {
        corpo: {
          dados: resumo({
            texto: {
              texto: "Este é o resumo de hoje.",
              origem: "reserva",
              criadoEm: "2026-12-03T10:31:00Z",
            },
          }),
        },
      },
    });
    renderizarComConsultas(<TelaDoResumo />);
    expect(await screen.findByText(/modelo padrão do Conforma/)).toBeInTheDocument();
  });

  it("sem novidade, diz que está tudo em dia", async () => {
    simularApi({
      "GET /api/v1/resumo": { corpo: { dados: resumo({ vazio: true, lista: [], texto: null }) } },
    });
    renderizarComConsultas(<TelaDoResumo />);
    expect(await screen.findByText("Está tudo em dia")).toBeInTheDocument();
  });

  it("abrir a tela só lê: nenhum pedido que altere ou gaste IA", async () => {
    const { pedidos } = simularApi({ "GET /api/v1/resumo": { corpo: { dados: resumo() } } });
    renderizarComConsultas(<TelaDoResumo />);
    await screen.findByText("Bom dia! Hoje há dois ajustes para corrigir.");
    expect(pedidos.map((p) => `${p.metodo} ${p.caminho}`)).toEqual(["GET /api/v1/resumo"]);
  });

  it("erro da API vira mensagem com botão de tentar de novo", async () => {
    simularApi({ "GET /api/v1/resumo": erroDaApi(500, "ERRO_INTERNO", "Falhou.") });
    renderizarComConsultas(<TelaDoResumo />);
    expect(await screen.findByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
  });
});

describe("PreferenciasDoResumo", () => {
  it("o e-mail vem ligado e o WhatsApp pede o número para mandar o código", async () => {
    simularApi({ "GET /api/v1/resumo/preferencias": { corpo: { dados: preferencia() } } });
    const { container } = renderizarComConsultas(<PreferenciasDoResumo />);
    expect(await screen.findByLabelText(/Receber o resumo por e-mail/)).toBeChecked();
    expect(screen.getByLabelText("Seu número com DDD")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Enviar código" })).toBeEnabled();
    expect(screen.queryByLabelText("Código de 6 dígitos")).not.toBeInTheDocument();
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
  });

  it("desliga o e-mail e salva, sem mexer no número", async () => {
    const { pedidos } = simularApi({
      "GET /api/v1/resumo/preferencias": { corpo: { dados: preferencia() } },
      "PUT /api/v1/resumo/preferencias": {
        corpo: { dados: preferencia({ emailLigado: false }) },
      },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<PreferenciasDoResumo />);
    await usuario.click(await screen.findByLabelText(/Receber o resumo por e-mail/));
    await usuario.click(screen.getByRole("button", { name: "Salvar" }));

    expect(await screen.findByText("Pronto, a sua escolha foi salva.")).toBeInTheDocument();
    expect(pedidos.find((p) => p.metodo === "PUT")?.corpo).toEqual({
      emailLigado: false,
      retirarWhatsapp: false,
    });
  });

  it("com o WhatsApp do escritório desconectado, avisa e não deixa ligar", async () => {
    simularApi({
      "GET /api/v1/resumo/preferencias": {
        corpo: { dados: preferencia({ whatsappDoEscritorioConectado: false }) },
      },
    });
    const { container } = renderizarComConsultas(<PreferenciasDoResumo />);
    expect(await screen.findByText(/O WhatsApp do escritório não está conectado/)).toBeVisible();
    expect(screen.queryByLabelText("Seu número com DDD")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Enviar código" })).not.toBeInTheDocument();
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
  });

  it("recusa número curto sem chamar a API", async () => {
    const { pedidos } = simularApi({
      "GET /api/v1/resumo/preferencias": { corpo: { dados: preferencia() } },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<PreferenciasDoResumo />);
    await usuario.type(await screen.findByLabelText("Seu número com DDD"), "+12345678");
    await usuario.click(screen.getByRole("button", { name: "Enviar código" }));
    expect(
      await screen.findByText("Digite o seu número com DDD, por exemplo (31) 99999-0000."),
    ).toBeInTheDocument();
    expect(pedidos.some((p) => p.metodo === "POST")).toBe(false);
  });

  it("pede o código, digita o que chegou e só então o número fica ligado", async () => {
    let confirmado = false;
    const { pedidos } = simularApi({
      "GET /api/v1/resumo/preferencias": () => ({
        corpo: {
          dados: confirmado
            ? preferencia({
                whatsappTelefone: "+5531999990000",
                whatsappAceitoEm: "2026-12-03T13:00:00Z",
              })
            : preferencia(),
        },
      }),
      "POST /api/v1/resumo/whatsapp/codigo": {
        status: 202,
        corpo: { dados: { validoAte: "2026-12-03T13:10:00.000Z" } },
      },
      "POST /api/v1/resumo/whatsapp/confirmar": () => {
        confirmado = true;
        return {
          corpo: {
            dados: preferencia({
              whatsappTelefone: "+5531999990000",
              whatsappAceitoEm: "2026-12-03T13:00:00Z",
            }),
          },
        };
      },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<PreferenciasDoResumo />);
    await usuario.type(await screen.findByLabelText("Seu número com DDD"), "(31) 99999-0000");
    await usuario.click(screen.getByRole("button", { name: "Enviar código" }));

    expect(await screen.findByLabelText("Código de 6 dígitos")).toBeInTheDocument();
    expect(screen.getByText(/O resumo ainda não vai para este número/)).toBeInTheDocument();
    expect(pedidos.find((p) => p.metodo === "POST")?.corpo).toEqual({ telefone: "+5531999990000" });

    await usuario.type(screen.getByLabelText("Código de 6 dígitos"), "482916");
    await usuario.click(screen.getByRole("button", { name: "Confirmar número" }));

    expect(await screen.findByText(/O resumo vai para \+5531999990000/)).toBeInTheDocument();
    expect(pedidos.filter((p) => p.metodo === "POST").at(-1)?.corpo).toEqual({ codigo: "482916" });
    expect(screen.queryByLabelText("Código de 6 dígitos")).not.toBeInTheDocument();
  });

  it("código incorreto mostra o motivo e o número segue desligado", async () => {
    simularApi({
      "GET /api/v1/resumo/preferencias": { corpo: { dados: preferencia() } },
      "POST /api/v1/resumo/whatsapp/codigo": {
        status: 202,
        corpo: { dados: { validoAte: "2026-12-03T13:10:00.000Z" } },
      },
      "POST /api/v1/resumo/whatsapp/confirmar": erroDaApi(
        422,
        "REGRA_DE_NEGOCIO",
        "Código incorreto. Confira o que chegou no WhatsApp.",
        [{ campo: "codigo", codigo: "codigo_invalido" }],
      ),
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<PreferenciasDoResumo />);
    await usuario.type(await screen.findByLabelText("Seu número com DDD"), "(31) 99999-0000");
    await usuario.click(screen.getByRole("button", { name: "Enviar código" }));
    await usuario.type(await screen.findByLabelText("Código de 6 dígitos"), "000000");
    await usuario.click(screen.getByRole("button", { name: "Confirmar número" }));
    expect(await screen.findByText(/Código incorreto/)).toBeInTheDocument();
    expect(screen.queryByText(/O resumo vai para/)).not.toBeInTheDocument();
  });

  it("recusa código que não tem 6 dígitos sem chamar a API", async () => {
    const { pedidos } = simularApi({
      "GET /api/v1/resumo/preferencias": { corpo: { dados: preferencia() } },
      "POST /api/v1/resumo/whatsapp/codigo": {
        status: 202,
        corpo: { dados: { validoAte: "2026-12-03T13:10:00.000Z" } },
      },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<PreferenciasDoResumo />);
    await usuario.type(await screen.findByLabelText("Seu número com DDD"), "(31) 99999-0000");
    await usuario.click(screen.getByRole("button", { name: "Enviar código" }));
    await usuario.type(await screen.findByLabelText("Código de 6 dígitos"), "123");
    await usuario.click(screen.getByRole("button", { name: "Confirmar número" }));
    expect(
      await screen.findByText("Digite os 6 dígitos que chegaram no WhatsApp."),
    ).toBeInTheDocument();
    expect(pedidos.filter((p) => p.metodo === "POST")).toHaveLength(1);
  });

  it("quem já tem número confirmado o vê e pode retirá-lo", async () => {
    const { pedidos } = simularApi({
      "GET /api/v1/resumo/preferencias": {
        corpo: {
          dados: preferencia({
            whatsappTelefone: "+5531999990000",
            whatsappAceitoEm: "2026-12-03T13:00:00Z",
          }),
        },
      },
      "PUT /api/v1/resumo/preferencias": { corpo: { dados: preferencia() } },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<PreferenciasDoResumo />);
    expect(await screen.findByText(/O resumo vai para \+5531999990000/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Enviar código" })).not.toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Retirar o número" }));
    await waitFor(() =>
      expect(pedidos.find((p) => p.metodo === "PUT")?.corpo).toEqual({
        emailLigado: true,
        retirarWhatsapp: true,
      }),
    );
  });
});

describe("TelaDoDescadastro", () => {
  const TOKEN = "t".repeat(43);

  it("só gasta o token no clique", async () => {
    const { pedidos } = simularApi({
      "POST /api/v1/publico/resumo/descadastro": { corpo: { dados: { descadastrado: true } } },
    });
    const usuario = userEvent.setup();
    const { container } = renderizarComConsultas(<TelaDoDescadastro token={TOKEN} />);
    expect(pedidos).toHaveLength(0);
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);

    await usuario.click(screen.getByRole("button", { name: /Parar de receber o resumo/ }));
    expect(await screen.findByText(/você não recebe mais o resumo/)).toBeInTheDocument();
    expect(pedidos[0]?.corpo).toEqual({ token: TOKEN });
  });

  it("link já usado ou vencido explica e aponta para as configurações", async () => {
    simularApi({
      "POST /api/v1/publico/resumo/descadastro": { corpo: { dados: { descadastrado: false } } },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<TelaDoDescadastro token={TOKEN} />);
    await usuario.click(screen.getByRole("button", { name: /Parar de receber o resumo/ }));
    expect(await screen.findByText(/já foi usado ou venceu/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Configurações › Resumo/ })).toHaveAttribute(
      "href",
      "/configuracoes/resumo",
    );
  });

  it("sem token na URL, avisa que o link está incompleto e não oferece o botão", () => {
    renderizarComConsultas(<TelaDoDescadastro token={null} />);
    expect(screen.getByText(/link está incompleto/)).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
