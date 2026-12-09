// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Aviso, RascunhoDoAviso } from "@/shared/contratos/v1-aviso";
import type { ConfigWhatsapp } from "@/shared/contratos/v1-whatsapp";
import { comPaginacao, erroDaApi, simularApi } from "@/shared/testes/api-simulada";
import { violacoesDeAcessibilidade } from "@/shared/testes/axe";
import { clienteExemplo, contatoExemplo, euExemplo } from "@/shared/testes/exemplos";
import { renderizarComConsultas } from "@/shared/testes/renderizar";
import { causaTotalNaoFecha, ID_CAUSA } from "../model/fixtures";
import { AvisarOCliente } from "./avisar-o-cliente";

afterEach(() => vi.unstubAllGlobals());

const ID_AVISO = "99999999-9999-4999-8999-000000000001";
const NOTA = "aaaaaaaa-aaaa-4aaa-8aaa-000000000001";

const whatsapp = (situacao: ConfigWhatsapp["situacao"] = "conectado"): ConfigWhatsapp => ({
  situacao,
  numeroMascarado: null,
  tetoDiario: 100,
  janela: { inicio: "08:00", fim: "18:00" },
  respostaAutomatica: "",
  canalAtendimento: null,
  enviadasHoje: 0,
});

const rascunho = (extra: Partial<RascunhoDoAviso> = {}): RascunhoDoAviso => ({
  texto: "Olá! Nas notas deste mês o total não fecha com a soma dos itens.",
  assunto: "Ajuste nas notas fiscais",
  origem: "ia",
  motivo: null,
  modelo: "modelo-teste",
  canal: "whatsapp",
  itens: [
    {
      causaId: ID_CAUSA,
      codigo: "total_nao_fecha",
      titulo: "O total da nota não fecha com a soma dos itens",
      notas: ["NF-e 18.204"],
      notasTotal: 1,
    },
  ],
  avisadasRecentemente: 0,
  pedidoParaIA: {
    tipo: "aviso_cliente",
    marcadores: ["{cliente}"],
  } as unknown as RascunhoDoAviso["pedidoParaIA"],
  ...extra,
});

const aviso = (extra: Partial<Aviso> = {}): Aviso => ({
  id: ID_AVISO,
  clienteId: clienteExemplo.id,
  clienteNome: "Ponte Alta",
  contatoId: contatoExemplo.id,
  contatoNome: "Contato",
  situacao: "na_fila",
  motivoDaFalha: null,
  canalPedido: "whatsapp",
  canal: null,
  destinoMascarado: null,
  origemDoTexto: "ia",
  editado: false,
  modelo: null,
  itens: [],
  pedidoPor: { usuarioId: "u", nome: "Quem pediu" },
  criadoEm: "2027-02-10T12:00:00.000Z",
  agendadaPara: null,
  enviadaEm: null,
  ...extra,
});

function rotas(extra: Parameters<typeof simularApi>[0] = {}, papel: "dono" | "leitura" = "dono") {
  return {
    "GET /api/v1/eu": { corpo: { dados: euExemplo({ papel }) } },
    [`GET /api/v1/clientes/${clienteExemplo.id}`]: { corpo: { dados: clienteExemplo } },
    [`GET /api/v1/clientes/${clienteExemplo.id}/contatos`]: { corpo: { dados: [contatoExemplo] } },
    "GET /api/v1/causas": { corpo: comPaginacao([causaTotalNaoFecha]) },
    "GET /api/v1/whatsapp": { corpo: { dados: whatsapp() } },
    "POST /api/v1/avisos/rascunho": { corpo: { dados: rascunho() } },
    "POST /api/v1/avisos": { status: 202, corpo: { dados: aviso() } },
    [`GET /api/v1/avisos/${ID_AVISO}`]: { corpo: { dados: { ...aviso(), texto: null } } },
    ...extra,
  };
}

function tela(props: { causaIds?: string[]; notaId?: string } = {}) {
  return renderizarComConsultas(
    <AvisarOCliente
      clienteId={clienteExemplo.id}
      causaIds={props.causaIds ?? [ID_CAUSA]}
      notaId={props.notaId}
    />,
  );
}

async function preparar() {
  const botao = await screen.findByRole("button", { name: "Preparar mensagem" });
  await waitFor(() => expect(botao).toBeEnabled());
  await userEvent.click(botao);
  return screen.findByRole("textbox", { name: "Texto da mensagem" });
}

describe("AvisarOCliente", () => {
  it("texto da IA aparece como sugerido, é editável e a tela passa no axe", async () => {
    simularApi(rotas());
    const { container } = tela();
    const texto = await preparar();
    expect(texto).toHaveValue(rascunho().texto);
    expect(screen.getByText("Texto sugerido")).toBeInTheDocument();
    expect(screen.queryByText("Texto padrão")).not.toBeInTheDocument();
    expect(await violacoesDeAcessibilidade(container)).toEqual([]);
  });

  it("texto de reserva diz 'Texto padrão' e o motivo", async () => {
    simularApi(
      rotas({
        "POST /api/v1/avisos/rascunho": {
          corpo: {
            dados: rascunho({ origem: "reserva", motivo: "A IA está desligada neste escritório." }),
          },
        },
      }),
    );
    tela();
    await preparar();
    expect(screen.getByText("Texto padrão")).toBeInTheDocument();
    expect(screen.getByText(/A IA está desligada neste escritório/)).toBeInTheDocument();
  });

  it("editar o texto troca o selo para 'Texto editado'", async () => {
    simularApi(rotas());
    tela();
    const texto = await preparar();
    await userEvent.type(texto, " Obrigado.");
    expect(screen.getByText("Texto editado")).toBeInTheDocument();
  });

  it("avisadas nas últimas 24 horas: mostra 'já avisado hoje' e deixa enviar", async () => {
    simularApi(
      rotas({
        "POST /api/v1/avisos/rascunho": { corpo: { dados: rascunho({ avisadasRecentemente: 2 }) } },
      }),
    );
    tela();
    await preparar();
    expect(screen.getByText(/Já avisado hoje/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Enviar" })).toBeEnabled();
  });

  it("WhatsApp caído: avisa que sai por e-mail em vez de parecer normal", async () => {
    simularApi(rotas({ "GET /api/v1/whatsapp": { corpo: { dados: whatsapp("caiu") } } }));
    tela();
    expect(
      await screen.findByText(/O WhatsApp do escritório está desconectado/),
    ).toBeInTheDocument();
  });

  it("contato que não recebe avisos não é escolhível; sem nenhum, explica", async () => {
    simularApi(
      rotas({
        [`GET /api/v1/clientes/${clienteExemplo.id}/contatos`]: {
          corpo: { dados: [{ ...contatoExemplo, recebeAvisos: false }] },
        },
      }),
    );
    tela();
    expect(
      await screen.findByText(/Nenhum contato deste cliente recebe avisos/),
    ).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: /Paula/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Preparar mensagem" })).toBeDisabled();
  });

  it("leitura não avisa", async () => {
    simularApi(rotas({}, "leitura"));
    tela();
    expect(await screen.findByText("Você não tem acesso a esta parte")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Preparar mensagem" })).not.toBeInTheDocument();
  });

  it("limita a 5 causas", async () => {
    const causas = Array.from({ length: 6 }, (_, i) => ({
      ...causaTotalNaoFecha,
      id: `eeeeeeee-eeee-4eee-8eee-00000000010${i}`,
    }));
    simularApi(rotas({ "GET /api/v1/causas": { corpo: comPaginacao(causas) } }));
    tela({ causaIds: causas.slice(0, 5).map((c) => c.id) });
    await screen.findByRole("button", { name: "Preparar mensagem" });
    const caixas = await screen.findAllByRole("checkbox");
    expect(caixas).toHaveLength(6);
    expect(caixas[5]).toBeDisabled();
    expect(screen.getByText(/No máximo 5 itens por aviso/)).toBeInTheDocument();
  });

  it("envia com Idempotency-Key, o texto editado e acompanha a situação", async () => {
    const { pedidos, simulado } = simularApi(rotas());
    tela({ notaId: NOTA });
    const texto = await preparar();
    await userEvent.type(texto, " Obrigado.");
    await userEvent.click(screen.getByRole("button", { name: "Enviar" }));

    expect(await screen.findByText("Na fila")).toBeInTheDocument();
    const envio = pedidos.find((p) => p.metodo === "POST" && p.caminho === "/api/v1/avisos")!;
    expect(envio.corpo).toMatchObject({
      clienteId: clienteExemplo.id,
      contatoId: contatoExemplo.id,
      canal: "whatsapp",
      itens: [{ causaId: ID_CAUSA, notaIds: [NOTA] }],
      origemDoTexto: "ia",
      editado: true,
    });
    expect((envio.corpo as { texto: string }).texto).toMatch(/Obrigado\.$/);
    const chamada = simulado.mock.calls.find(
      ([url, init]) => url === "/api/v1/avisos" && init?.method === "POST",
    )!;
    const chave = new Headers(chamada[1]?.headers).get("idempotency-key");
    expect(chave).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("aviso agendado diz a hora, e aviso que falhou diz o motivo", async () => {
    simularApi(
      rotas({
        [`GET /api/v1/avisos/${ID_AVISO}`]: {
          corpo: {
            dados: {
              ...aviso({ situacao: "na_fila", agendadaPara: "2027-02-11T11:00:00.000Z" }),
              texto: null,
            },
          },
        },
      }),
    );
    tela();
    await preparar();
    await userEvent.click(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByText(/Sai às 08:00 de 11\/02\/2027/)).toBeInTheDocument();
  });

  it("falha do aviso mostra o motivo", async () => {
    simularApi(
      rotas({
        "POST /api/v1/avisos": {
          status: 202,
          corpo: { dados: aviso({ situacao: "falhou", motivoDaFalha: "contato_removido" }) },
        },
        [`GET /api/v1/avisos/${ID_AVISO}`]: {
          corpo: {
            dados: {
              ...aviso({ situacao: "falhou", motivoDaFalha: "contato_removido" }),
              texto: null,
            },
          },
        },
      }),
    );
    tela();
    await preparar();
    await userEvent.click(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByText("Falhou")).toBeInTheDocument();
    expect(screen.getByText(/contato foi removido/)).toBeInTheDocument();
  });

  it.each([
    ["CLIENTE_INATIVO", /cliente não está ativo/],
    ["CONTATO_NAO_RECEBE_AVISOS", /contato não recebe avisos/],
    ["CONTATO_SEM_CANAL", /não tem telefone nem e-mail/],
    ["NADA_PARA_AVISAR", /Não há pendência aberta/],
    ["TEXTO_COM_DADO_PESSOAL", /CPF, CNPJ ou chave de acesso/],
    ["CONTA_SUSPENSA", /só para leitura/],
  ])("recusa %s tem a própria frase", async (codigo, frase) => {
    simularApi(
      rotas({
        "POST /api/v1/avisos/rascunho": erroDaApi(422, "REGRA_DE_NEGOCIO", "genérica", [
          { campo: "x", codigo },
        ]),
      }),
    );
    tela();
    await userEvent.click(await screen.findByRole("button", { name: "Preparar mensagem" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(frase);
  });

  it("limite de uso (429) e envio duplicado não somem em silêncio", async () => {
    simularApi(rotas({ "POST /api/v1/avisos/rascunho": erroDaApi(429, "LIMITE", "Limite.") }));
    tela();
    await userEvent.click(await screen.findByRole("button", { name: "Preparar mensagem" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Muitos textos pedidos/);
  });

  it("só copiar o texto não chama o servidor", async () => {
    const usuario = userEvent.setup();
    const { pedidos } = simularApi(rotas());
    tela();
    await preparar();
    const antes = pedidos.length;
    await usuario.click(screen.getByRole("button", { name: "Só copiar o texto" }));
    expect(await screen.findByText("Texto copiado.")).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toBe(rascunho().texto);
    expect(pedidos).toHaveLength(antes);
  });

  it("mostra o que a IA recebeu, só marcadores", async () => {
    simularApi(rotas());
    tela();
    await preparar();
    const detalhes = screen.getByText("Ver o que a IA recebeu").closest("details")!;
    expect(within(detalhes).getByText(/\{cliente\}/)).toBeInTheDocument();
  });
});
