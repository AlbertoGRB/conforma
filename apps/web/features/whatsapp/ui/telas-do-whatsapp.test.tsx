// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ConfigWhatsapp, MensagemHistorico } from "@/shared/contratos/v1-whatsapp";
import { comPaginacao, erroDaApi, simularApi } from "@/shared/testes/api-simulada";
import { violacoesDeAcessibilidade } from "@/shared/testes/axe";
import { euExemplo } from "@/shared/testes/exemplos";
import { renderizarComConsultas } from "@/shared/testes/renderizar";
import { ConexaoWhatsapp } from "./conexao-whatsapp";
import { HistoricoDeEnvios } from "./historico-de-envios";

afterEach(() => vi.unstubAllGlobals());

const PNG = "data:image/png;base64,iVBORw0KGgo=";

const config = (extra: Partial<ConfigWhatsapp> = {}): ConfigWhatsapp => ({
  situacao: "conectado",
  numeroMascarado: "+55 11 9••••-0090",
  tetoDiario: 100,
  janela: { inicio: "08:00", fim: "20:00" },
  respostaAutomatica: "Este número só envia avisos.",
  canalAtendimento: null,
  enviadasHoje: 12,
  ...extra,
});

const comoDono = (c: ConfigWhatsapp, papel: "dono" | "analista" = "dono") => ({
  "GET /api/v1/eu": { corpo: { dados: euExemplo({ papel }) } },
  "GET /api/v1/whatsapp": { corpo: { dados: c } },
});

describe("ConexaoWhatsapp", () => {
  it("desconectado: explica o número dedicado e só conecta depois da confirmação", async () => {
    const { pedidos } = simularApi({
      ...comoDono(config({ situacao: "desconectado", numeroMascarado: null })),
      "POST /api/v1/whatsapp/conectar": {
        status: 202,
        corpo: { dados: { qr: PNG, expiraEm: new Date(Date.now() + 60_000).toISOString() } },
      },
    });
    const usuario = userEvent.setup();
    const { container } = renderizarComConsultas(<ConexaoWhatsapp />);

    expect(await screen.findByText(/Conecte um número diferente do WhatsApp/)).toBeInTheDocument();
    expect(screen.getByText("Não conectado")).toBeInTheDocument();
    const botao = screen.getByRole("button", { name: "Conectar o número" });
    expect(botao).toBeDisabled();
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);

    await usuario.click(
      screen.getByRole("checkbox", { name: "Confirmo que é um número separado, só para avisos" }),
    );
    await usuario.click(botao);
    await waitFor(() =>
      expect(pedidos.find((p) => p.caminho === "/api/v1/whatsapp/conectar")?.corpo).toEqual({
        confirmoNumeroDedicado: true,
      }),
    );
  });

  it("aguardando: mostra o código com texto alternativo e passa no axe", async () => {
    simularApi({
      ...comoDono(config({ situacao: "aguardando_qr" })),
      "GET /api/v1/whatsapp/qr": {
        corpo: { dados: { qr: PNG, expiraEm: new Date(Date.now() + 60_000).toISOString() } },
      },
    });
    const { container } = renderizarComConsultas(<ConexaoWhatsapp />);

    const imagem = await screen.findByRole("img", { name: /Código QR para conectar/ });
    expect(imagem).toHaveAttribute("src", PNG);
    expect(screen.getByText(/Aponte a câmera para este código/)).toBeInTheDocument();
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
  });

  it("aguardando: código expirado oferece gerar outro", async () => {
    const { pedidos } = simularApi({
      ...comoDono(config({ situacao: "aguardando_qr" })),
      "GET /api/v1/whatsapp/qr": {
        corpo: { dados: { qr: PNG, expiraEm: new Date(Date.now() - 1000).toISOString() } },
      },
      "POST /api/v1/whatsapp/conectar": {
        status: 202,
        corpo: { dados: { qr: PNG, expiraEm: new Date(Date.now() + 60_000).toISOString() } },
      },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<ConexaoWhatsapp />);

    expect(await screen.findByText("O código expirou")).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Gerar outro código" }));
    await waitFor(() =>
      expect(pedidos.some((p) => p.caminho === "/api/v1/whatsapp/conectar")).toBe(true),
    );
  });

  it("aguardando: quando o qr diz conectado, a tela passa para conectado", async () => {
    let leituras = 0;
    simularApi({
      "GET /api/v1/eu": { corpo: { dados: euExemplo() } },
      "GET /api/v1/whatsapp": () => ({
        corpo: {
          dados: config({ situacao: ++leituras === 1 ? "aguardando_qr" : "conectado" }),
        },
      }),
      "GET /api/v1/whatsapp/qr": { corpo: { dados: { situacao: "conectado" } } },
    });
    renderizarComConsultas(<ConexaoWhatsapp />);

    expect(await screen.findByText(/12 de 100 mensagens enviadas hoje/)).toBeInTheDocument();
  });

  it("conectado: mostra número mascarado, uso do teto e passa no axe", async () => {
    simularApi(comoDono(config()));
    const { container } = renderizarComConsultas(<ConexaoWhatsapp />);

    expect(await screen.findByText("+55 11 9••••-0090")).toBeInTheDocument();
    expect(screen.getByText("12 de 100 mensagens enviadas hoje")).toBeInTheDocument();
    expect(screen.getByLabelText("Teto de mensagens por dia")).toHaveValue(100);
    expect(screen.getByLabelText("Enviar a partir das")).toHaveValue("08:00");
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
  });

  it("conectado: salva a configuração e recusa teto acima de 150 sem chamar a API", async () => {
    const { pedidos } = simularApi({
      ...comoDono(config()),
      "PATCH /api/v1/whatsapp": { corpo: { dados: config({ tetoDiario: 120 }) } },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<ConexaoWhatsapp />);

    const teto = await screen.findByLabelText("Teto de mensagens por dia");
    await usuario.clear(teto);
    await usuario.type(teto, "151");
    await usuario.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await screen.findByText("Informe um número inteiro de 1 a 150.")).toBeInTheDocument();
    expect(pedidos.some((p) => p.metodo === "PATCH")).toBe(false);

    await usuario.clear(teto);
    await usuario.type(teto, "120");
    await usuario.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() =>
      expect(pedidos.find((p) => p.metodo === "PATCH")?.corpo).toMatchObject({
        tetoDiario: 120,
        janela: { inicio: "08:00", fim: "20:00" },
        canalAtendimento: null,
      }),
    );
    expect(await screen.findByText("Alterações salvas.")).toBeInTheDocument();
  });

  it("conectado: o teste de envio manda o telefone em E.164 e avisa quando passa do limite", async () => {
    const { pedidos } = simularApi({
      ...comoDono(config()),
      "POST /api/v1/whatsapp/teste": { status: 202, corpo: { dados: null } },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<ConexaoWhatsapp />);

    const campo = await screen.findByLabelText("Telefone que recebe o teste");
    await usuario.type(campo, "123");
    await usuario.click(screen.getByRole("button", { name: "Enviar mensagem de teste" }));
    expect(await screen.findByText(/Informe um telefone com DDD/)).toBeInTheDocument();

    await usuario.clear(campo);
    await usuario.type(campo, "(11) 91234-5678");
    await usuario.click(screen.getByRole("button", { name: "Enviar mensagem de teste" }));
    await waitFor(() =>
      expect(pedidos.find((p) => p.caminho === "/api/v1/whatsapp/teste")?.corpo).toEqual({
        telefone: "+5511912345678",
      }),
    );
    expect(await screen.findByText(/Teste na fila/)).toBeInTheDocument();
  });

  it("conectado: o teste recusado por limite diz que já foram os 3 de hoje", async () => {
    simularApi({
      ...comoDono(config()),
      "POST /api/v1/whatsapp/teste": erroDaApi(429, "LIMITE", "Muitas."),
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<ConexaoWhatsapp />);

    await usuario.type(await screen.findByLabelText("Telefone que recebe o teste"), "11912345678");
    await usuario.click(screen.getByRole("button", { name: "Enviar mensagem de teste" }));
    expect(await screen.findByText(/Você já fez os 3 testes de hoje/)).toBeInTheDocument();
  });

  it("conectado: desconectar pede confirmação", async () => {
    const { pedidos } = simularApi({
      ...comoDono(config()),
      "DELETE /api/v1/whatsapp": { status: 204 },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<ConexaoWhatsapp />);

    await usuario.click(await screen.findByRole("button", { name: "Desconectar" }));
    expect(pedidos.some((p) => p.metodo === "DELETE")).toBe(false);
    await usuario.click(screen.getByRole("button", { name: "Sim, desconectar" }));
    await waitFor(() => expect(pedidos.some((p) => p.metodo === "DELETE")).toBe(true));
  });

  it("caiu: avisa que os avisos saem por e-mail e oferece reconectar", async () => {
    const { pedidos } = simularApi({
      ...comoDono(config({ situacao: "caiu" })),
      "POST /api/v1/whatsapp/conectar": {
        status: 202,
        corpo: { dados: { qr: PNG, expiraEm: new Date(Date.now() + 60_000).toISOString() } },
      },
    });
    const usuario = userEvent.setup();
    const { container } = renderizarComConsultas(<ConexaoWhatsapp />);

    expect(await screen.findByText("O número de avisos caiu")).toBeInTheDocument();
    expect(screen.getByText(/saem por e-mail/)).toBeInTheDocument();
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
    await usuario.click(screen.getByRole("button", { name: "Reconectar" }));
    await waitFor(() =>
      expect(pedidos.some((p) => p.caminho === "/api/v1/whatsapp/conectar")).toBe(true),
    );
  });

  it("quem não é dono vê tudo desabilitado e sem os botões de ação", async () => {
    simularApi(comoDono(config(), "analista"));
    renderizarComConsultas(<ConexaoWhatsapp />);

    expect(await screen.findByLabelText("Teto de mensagens por dia")).toBeDisabled();
    expect(screen.getByText("Só quem é dono do escritório muda estas opções.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Desconectar" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Salvar" })).not.toBeInTheDocument();
  });

  it("mostra o erro com o código para o suporte e deixa tentar de novo", async () => {
    simularApi({
      "GET /api/v1/eu": { corpo: { dados: euExemplo() } },
      "GET /api/v1/whatsapp": {
        status: 500,
        corpo: {
          erro: { codigo: "ERRO_INTERNO", mensagem: "Algo deu errado.", idRequisicao: "req-3" },
        },
      },
    });
    renderizarComConsultas(<ConexaoWhatsapp />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Código para o suporte: req-3.");
    expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
  });

  it("sem permissão", async () => {
    simularApi({
      "GET /api/v1/eu": { corpo: { dados: euExemplo({ papel: "leitura" }) } },
      "GET /api/v1/whatsapp": erroDaApi(403, "SEM_PERMISSAO", "Sem permissão."),
    });
    renderizarComConsultas(<ConexaoWhatsapp />);
    expect(await screen.findByText("Você não tem acesso a esta parte")).toBeInTheDocument();
  });
});

const mensagem = (extra: Partial<MensagemHistorico> = {}): MensagemHistorico => ({
  id: "m-1",
  tipo: "aviso_cliente",
  canal: "whatsapp",
  destinoMascarado: "+55 11 9••••-5678",
  situacao: "entregue",
  criadaEm: "2026-11-24T17:05:00.000Z",
  enviadaEm: "2026-11-24T17:06:00.000Z",
  ...extra,
});

describe("HistoricoDeEnvios", () => {
  it("lista com destino mascarado e data e hora, e passa no axe", async () => {
    simularApi({
      "GET /api/v1/mensagens": {
        corpo: comPaginacao([
          mensagem(),
          mensagem({ id: "m-2", canal: "email", situacao: "caiu_para_email" }),
        ]),
      },
    });
    const { container } = renderizarComConsultas(<HistoricoDeEnvios />);

    const tabela = await screen.findByRole("table", { name: "Envios do escritório" });
    expect(tabela).toHaveTextContent("24/11/2026 14:06");
    expect(tabela).toHaveTextContent("+55 11 9••••-5678");
    expect(tabela).toHaveTextContent("Aviso ao cliente");
    expect(tabela).toHaveTextContent("Caiu para e-mail");
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
  });

  it("filtra por canal, situação e tipo mandando na consulta", async () => {
    const { simulado } = simularApi({
      "GET /api/v1/mensagens": { corpo: comPaginacao([mensagem()]) },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<HistoricoDeEnvios />);

    await screen.findByRole("table");
    await usuario.selectOptions(screen.getByLabelText("Canal"), "email");
    await usuario.selectOptions(screen.getByLabelText("Situação"), "falhou");
    await usuario.selectOptions(screen.getByLabelText("Tipo"), "teste");

    await waitFor(() => {
      const ultima = String(simulado.mock.calls.at(-1)?.[0]);
      expect(ultima).toContain("canal=email");
      expect(ultima).toContain("situacao=falhou");
      expect(ultima).toContain("tipo=teste");
    });
  });

  it("vazio de verdade e vazio por filtro são diferentes", async () => {
    simularApi({ "GET /api/v1/mensagens": { corpo: comPaginacao([]) } });
    const usuario = userEvent.setup();
    renderizarComConsultas(<HistoricoDeEnvios />);

    expect(await screen.findByText("Nenhum envio ainda")).toBeInTheDocument();
    await usuario.selectOptions(screen.getByLabelText("Canal"), "whatsapp");
    expect(await screen.findByText("Nenhum envio com estes filtros")).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Limpar os filtros" }));
    expect(await screen.findByText("Nenhum envio ainda")).toBeInTheDocument();
  });

  it("pagina", async () => {
    const { simulado } = simularApi({
      "GET /api/v1/mensagens": { corpo: comPaginacao([mensagem()], 1, 20, 45) },
    });
    const usuario = userEvent.setup();
    renderizarComConsultas(<HistoricoDeEnvios />);

    await usuario.click(await screen.findByRole("button", { name: "Próxima" }));
    await waitFor(() => expect(String(simulado.mock.calls.at(-1)?.[0])).toContain("pagina=2"));
  });

  it("erro com o código para o suporte, e sem permissão", async () => {
    simularApi({
      "GET /api/v1/mensagens": {
        status: 500,
        corpo: {
          erro: { codigo: "ERRO_INTERNO", mensagem: "Algo deu errado.", idRequisicao: "req-5" },
        },
      },
    });
    const { unmount } = renderizarComConsultas(<HistoricoDeEnvios />);
    expect(await screen.findByRole("alert")).toHaveTextContent("req-5");
    unmount();

    simularApi({ "GET /api/v1/mensagens": erroDaApi(403, "SEM_PERMISSAO", "Sem.") });
    renderizarComConsultas(<HistoricoDeEnvios />);
    expect(await screen.findByText("Você não tem acesso a esta parte")).toBeInTheDocument();
  });
});
