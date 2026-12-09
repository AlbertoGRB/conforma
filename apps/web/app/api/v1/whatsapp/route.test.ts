import { hashDoDestino } from "@conforma/dominio/mensagem";
import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET as listarMensagens } from "@/app/api/v1/mensagens/route";
import { usarDependencias } from "@/server/dependencias";
import {
  comParametros,
  criarFalsas,
  ESCRITORIO_A,
  ESCRITORIO_B,
  requisicao,
  type Falsas,
} from "@/server/testes/falsas";
import { usarDependenciasDaWhatsapp } from "@/server/whatsapp/dependencias";
import {
  criarFalsasDaWhatsapp,
  PADRAO,
  SEGREDO_DO_DESTINO,
  type FalsasDaWhatsapp,
} from "@/server/whatsapp/testes/falsas";
import { POST as conectar } from "./conectar/route";
import { GET as lerQr } from "./qr/route";
import { POST as testar } from "./teste/route";
import { DELETE, GET, PATCH } from "./route";

let falsas: Falsas;
let w: FalsasDaWhatsapp;
beforeEach(() => {
  falsas = criarFalsas();
  w = criarFalsasDaWhatsapp();
  usarDependencias(falsas);
  usarDependenciasDaWhatsapp(w);
});
afterEach(() => {
  usarDependencias(null);
  usarDependenciasDaWhatsapp(null);
});

const nada = comParametros({});
const NUMERO = "+5511987651234";

async function ligar(situacao: "aguardando_qr" | "conectado" | "caiu" = "conectado") {
  await w.repositorio.prepararInstancia({
    escritorioId: ESCRITORIO_A,
    instancia: "conforma-aaaaaaaaaaaaaaaa",
    segredo: JSON.stringify({ token: "t", segredo: "s" }),
    confirmouEm: new Date(),
  });
  w.estado.configuracoes.set(ESCRITORIO_A, {
    ...PADRAO,
    situacao,
    numeroMascarado: situacao === "conectado" ? "+55 11 9••••-1234" : null,
  });
}

const chamarConectar = (corpo: unknown = { confirmoNumeroDedicado: true }) =>
  conectar(requisicao("/api/v1/whatsapp/conectar", { metodo: "POST", corpo }), nada);
const chamarTeste = (corpo: unknown = { telefone: NUMERO }) =>
  testar(requisicao("/api/v1/whatsapp/teste", { metodo: "POST", corpo }), nada);

describe("GET /api/v1/whatsapp", () => {
  it("sem número ligado devolve a configuração padrão, desconectada", async () => {
    falsas.entrarComo("analista");
    const resposta = await GET(requisicao("/api/v1/whatsapp"), nada);
    expect(resposta.status).toBe(200);
    expect((await resposta.json()).dados).toMatchObject({
      situacao: "desconectado",
      numeroMascarado: null,
      tetoDiario: 150,
      janela: { inicio: "08:00", fim: "20:00" },
      canalAtendimento: null,
      enviadasHoje: 0,
    });
  });

  it("com número ligado traz a máscara e quantas saíram hoje, sem o nome da instância", async () => {
    await ligar();
    w.estado.enviadasHoje.set(ESCRITORIO_A, 12);
    falsas.entrarComo("dono");
    const { dados } = await (await GET(requisicao("/api/v1/whatsapp"), nada)).json();
    expect(dados).toMatchObject({
      situacao: "conectado",
      numeroMascarado: "+55 11 9••••-1234",
      enviadasHoje: 12,
    });
    expect(JSON.stringify(dados)).not.toContain("conforma-");
  });

  it("não vaza a configuração de outro escritório", async () => {
    await ligar();
    falsas.entrarComo("dono", ESCRITORIO_B);
    const { dados } = await (await GET(requisicao("/api/v1/whatsapp"), nada)).json();
    expect(dados.situacao).toBe("desconectado");
  });
});

describe("PATCH /api/v1/whatsapp", () => {
  const mudar = (corpo: unknown) =>
    PATCH(requisicao("/api/v1/whatsapp", { metodo: "PATCH", corpo }), nada);

  it("o dono ajusta teto, janela e resposta", async () => {
    await ligar();
    falsas.entrarComo("dono");
    const resposta = await mudar({
      tetoDiario: 80,
      janela: { inicio: "09:00", fim: "18:30" },
      respostaAutomatica: "Fale pelo e-mail.",
      canalAtendimento: "atendimento@escritorio.test",
    });
    expect(resposta.status).toBe(200);
    expect((await resposta.json()).dados).toMatchObject({
      tetoDiario: 80,
      janela: { inicio: "09:00", fim: "18:30" },
      respostaAutomatica: "Fale pelo e-mail.",
      canalAtendimento: "atendimento@escritorio.test",
    });
  });

  it("analista e leitura recebem 403", async () => {
    await ligar();
    for (const papel of ["analista", "leitura"] as const) {
      falsas.entrarComo(papel);
      expect((await mudar({ tetoDiario: 10 })).status).toBe(403);
    }
  });

  it("recusa teto acima de 150, janela invertida e corpo vazio (400)", async () => {
    await ligar();
    falsas.entrarComo("dono");
    expect((await mudar({ tetoDiario: 151 })).status).toBe(400);
    expect((await mudar({ janela: { inicio: "20:00", fim: "08:00" } })).status).toBe(400);
    expect((await mudar({})).status).toBe(400);
    expect((await mudar({ instancia: "x" })).status).toBe(400);
  });

  it("sem número conectado ainda responde 422", async () => {
    falsas.entrarComo("dono");
    const resposta = await mudar({ tetoDiario: 10 });
    expect(resposta.status).toBe(422);
    expect((await resposta.json()).erro.detalhes).toEqual([
      { campo: "whatsapp", codigo: "whatsapp_nao_conectado" },
    ]);
  });
});

describe("POST /api/v1/whatsapp/conectar", () => {
  it("cria a instância com o webhook e o segredo, guarda o segredo e devolve o QR pronto para <img> (202)", async () => {
    falsas.entrarComo("dono");
    const resposta = await chamarConectar();
    expect(resposta.status).toBe(202);
    const { dados } = await resposta.json();
    expect(dados.qr).toMatch(/^data:image\/png;base64,/);
    expect(typeof dados.expiraEm).toBe("string");

    const criada = w.estado.instanciasCriadas[0];
    expect(criada?.nome).toMatch(/^conforma-[0-9a]{16}$/);
    expect(criada?.url).toBe(`http://localhost:3000/api/v1/webhooks/whatsapp/${criada?.nome}`);
    expect(criada?.segredo).toBe("segredo-de-teste-1");
    expect(w.estado.configuracoes.get(ESCRITORIO_A)?.situacao).toBe("aguardando_qr");
    expect(JSON.parse(w.estado.instancias.get(ESCRITORIO_A)?.segredo ?? "{}")).toEqual({
      token: "token-da-instancia",
      segredo: "segredo-de-teste-1",
    });
    expect(JSON.stringify(dados)).not.toContain("segredo");
  });

  it("sem a confirmação do número dedicado, 400 e nada é criado", async () => {
    falsas.entrarComo("dono");
    for (const corpo of [
      {},
      { confirmoNumeroDedicado: false },
      { confirmoNumeroDedicado: "sim" },
    ]) {
      expect((await chamarConectar(corpo)).status).toBe(400);
    }
    expect(w.estado.instanciasCriadas).toHaveLength(0);
  });

  it("só o dono conecta", async () => {
    for (const papel of ["analista", "leitura"] as const) {
      falsas.entrarComo(papel);
      expect((await chamarConectar()).status).toBe(403);
    }
  });

  it("já conectado, 422 ja_conectado, sem mexer na instância", async () => {
    await ligar("conectado");
    falsas.entrarComo("dono");
    const resposta = await chamarConectar();
    expect(resposta.status).toBe(422);
    expect((await resposta.json()).erro.detalhes[0].codigo).toBe("ja_conectado");
    expect(w.estado.instanciasCriadas).toHaveLength(0);
    expect(w.estado.desconectadas).toHaveLength(0);
  });

  it("uma tentativa anterior sem QR lido é desfeita antes de abrir outra", async () => {
    await ligar("aguardando_qr");
    falsas.entrarComo("dono");
    expect((await chamarConectar()).status).toBe(202);
    expect(w.estado.desconectadas).toEqual(["conforma-aaaaaaaaaaaaaaaa"]);
    expect(w.estado.instancias.get(ESCRITORIO_A)?.instancia).not.toBe("conforma-aaaaaaaaaaaaaaaa");
  });

  it("Evolution fora do ar vira 422 whatsapp_indisponivel", async () => {
    w.estado.evolutionForaDoAr = true;
    falsas.entrarComo("dono");
    const resposta = await chamarConectar();
    expect(resposta.status).toBe(422);
    const corpo = await resposta.json();
    expect(corpo.erro.codigo).toBe("REGRA_DE_NEGOCIO");
    expect(corpo.erro.detalhes).toEqual([{ campo: "whatsapp", codigo: "whatsapp_indisponivel" }]);
    expect(w.estado.instancias.size).toBe(0);
  });
});

describe("GET /api/v1/whatsapp/qr", () => {
  const ler = () => lerQr(requisicao("/api/v1/whatsapp/qr"), nada);

  it("aguardando leitura devolve o QR atual", async () => {
    await ligar("aguardando_qr");
    falsas.entrarComo("dono");
    const { dados } = await (await ler()).json();
    expect(dados.qr).toMatch(/^data:image\/png;base64,/);
  });

  it("já conectado devolve { situacao: conectado }, sem pedir QR", async () => {
    await ligar("conectado");
    falsas.entrarComo("dono");
    expect((await (await ler()).json()).dados).toEqual({ situacao: "conectado" });
  });

  it("a Evolution diz que conectou antes do webhook chegar", async () => {
    await ligar("aguardando_qr");
    w.estado.qr = "conectado";
    falsas.entrarComo("dono");
    expect((await (await ler()).json()).dados).toEqual({ situacao: "conectado" });
  });

  it("sem conexão em andamento, 404", async () => {
    falsas.entrarComo("dono");
    expect((await ler()).status).toBe(404);
  });

  it("analista recebe 403", async () => {
    await ligar("aguardando_qr");
    falsas.entrarComo("analista");
    expect((await ler()).status).toBe(403);
  });
});

describe("DELETE /api/v1/whatsapp", () => {
  const apagar = () => DELETE(requisicao("/api/v1/whatsapp", { metodo: "DELETE" }), nada);

  it("o dono desconecta (204): sai da Evolution e volta para desconectado", async () => {
    await ligar("conectado");
    falsas.entrarComo("dono");
    expect((await apagar()).status).toBe(204);
    expect(w.estado.desconectadas).toEqual(["conforma-aaaaaaaaaaaaaaaa"]);
    expect(w.estado.configuracoes.get(ESCRITORIO_A)).toMatchObject({
      situacao: "desconectado",
      numeroMascarado: null,
    });
    expect(w.estado.instancias.has(ESCRITORIO_A)).toBe(false);
  });

  it("Evolution fora do ar: 422 e a conexão não é dada como encerrada", async () => {
    await ligar("conectado");
    w.estado.evolutionForaDoAr = true;
    falsas.entrarComo("dono");
    expect((await apagar()).status).toBe(422);
    expect(w.estado.configuracoes.get(ESCRITORIO_A)?.situacao).toBe("conectado");
  });

  it("sem nada conectado também responde 204", async () => {
    falsas.entrarComo("dono");
    expect((await apagar()).status).toBe(204);
  });

  it("analista recebe 403", async () => {
    await ligar();
    falsas.entrarComo("analista");
    expect((await apagar()).status).toBe(403);
    expect(w.estado.desconectadas).toHaveLength(0);
  });
});

describe("POST /api/v1/whatsapp/teste", () => {
  it("grava só a máscara e o hash, e põe o número só na fila (202)", async () => {
    await ligar();
    falsas.entrarComo("dono");
    const resposta = await chamarTeste();
    expect(resposta.status).toBe(202);

    const gravada = w.estado.testes[0];
    expect(gravada?.destinoMascarado).toBe("+55 11 9••••-1234");
    expect(gravada?.destinoHash).toBe(hashDoDestino(NUMERO, SEGREDO_DO_DESTINO));
    expect(gravada?.destinoHash).not.toBe(createHash("sha256").update(NUMERO).digest("hex"));
    expect(JSON.stringify(gravada)).not.toContain("987651234");

    expect(w.estado.fila).toEqual([
      {
        fila: "mensagens",
        mensagem: {
          mensagemId: "00000000-0000-4000-8000-000000000001",
          preferencia: "whatsapp",
          telefone: NUMERO,
        },
      },
    ]);
    expect(falsas.linhasDeLog.join("\n")).not.toContain("987651234");
  });

  it("a quarta tentativa do dia recebe 429 e nada entra na fila", async () => {
    await ligar();
    falsas.entrarComo("dono");
    for (let i = 0; i < 3; i++) expect((await chamarTeste()).status).toBe(202);
    const quarta = await chamarTeste();
    expect(quarta.status).toBe(429);
    expect(quarta.headers.get("retry-after")).not.toBeNull();
    expect(w.estado.fila).toHaveLength(3);
  });

  it("o limite é por escritório", async () => {
    await ligar();
    falsas.entrarComo("dono");
    for (let i = 0; i < 3; i++) await chamarTeste();
    falsas.entrarComo("dono", ESCRITORIO_B);
    // o escritório B não tem número: a recusa é 422, e não 429
    expect((await chamarTeste()).status).toBe(422);
  });

  it("sem número conectado, 422 whatsapp_desconectado", async () => {
    await ligar("caiu");
    falsas.entrarComo("dono");
    const resposta = await chamarTeste();
    expect(resposta.status).toBe(422);
    expect((await resposta.json()).erro.detalhes[0].codigo).toBe("whatsapp_desconectado");
    expect(w.estado.fila).toHaveLength(0);
  });

  it("telefone fora do formato E.164 é 400; analista é 403", async () => {
    await ligar();
    falsas.entrarComo("dono");
    for (const telefone of ["11987651234", "+55 11 98765-1234", "", "+0123456789"]) {
      expect((await chamarTeste({ telefone })).status).toBe(400);
    }
    // corpo inválido não gasta a cota de 3 por dia
    expect(falsas.contadores.get(`whatsapp_teste:${ESCRITORIO_A}`)).toBeUndefined();
    falsas.entrarComo("analista");
    expect((await chamarTeste()).status).toBe(403);
  });
});

describe("GET /api/v1/mensagens", () => {
  const ler = (consulta = "") => listarMensagens(requisicao(`/api/v1/mensagens${consulta}`), nada);

  async function popular() {
    await ligar();
    w.estado.mensagens.push(
      ...Array.from({ length: 25 }, (_, i) => ({
        id: `00000000-0000-4000-8000-${String(100 + i).padStart(12, "0")}`,
        escritorioId: ESCRITORIO_A,
        tipo: (i % 5 === 0 ? "alerta" : "aviso_cliente") as "alerta" | "aviso_cliente",
        canal: (i % 2 === 0 ? "whatsapp" : "email") as "whatsapp" | "email",
        destinoMascarado: "+55 11 9••••-1234",
        situacao: "enviada" as const,
        criadaEm: "2026-11-24T12:00:00.000Z",
        enviadaEm: "2026-11-24T12:00:30.000Z",
        texto: "TEXTO-QUE-NAO-PODE-SAIR",
      })),
      {
        id: "00000000-0000-4000-8000-000000000999",
        escritorioId: ESCRITORIO_B,
        tipo: "aviso_cliente",
        canal: "whatsapp",
        destinoMascarado: "+55 21 9••••-0000",
        situacao: "enviada",
        criadaEm: "2026-11-24T12:00:00.000Z",
        enviadaEm: null,
        texto: "x",
      },
    );
  }

  it("dono e analista leem, paginado, sem o texto nem o hash", async () => {
    await popular();
    for (const papel of ["dono", "analista"] as const) {
      falsas.entrarComo(papel);
      const resposta = await ler("?porPagina=10");
      expect(resposta.status).toBe(200);
      const corpo = await resposta.json();
      expect(corpo.dados).toHaveLength(10);
      expect(corpo.paginacao).toMatchObject({
        total: 25,
        pagina: 1,
        porPagina: 10,
        totalDePaginas: 3,
      });
      expect(JSON.stringify(corpo)).not.toContain("TEXTO-QUE-NAO-PODE-SAIR");
      expect(corpo.dados[0]).toEqual({
        id: expect.any(String),
        tipo: expect.any(String),
        canal: expect.any(String),
        destinoMascarado: "+55 11 9••••-1234",
        situacao: "enviada",
        criadaEm: expect.any(String),
        enviadaEm: expect.any(String),
      });
    }
  });

  it("filtra por canal, tipo e situação, e só mostra o próprio escritório", async () => {
    await popular();
    falsas.entrarComo("dono");
    const porCanal = await (await ler("?canal=email&porPagina=100")).json();
    expect(porCanal.dados.every((m: { canal: string }) => m.canal === "email")).toBe(true);
    expect(porCanal.paginacao.total).toBe(12);
    expect((await (await ler("?tipo=alerta")).json()).paginacao.total).toBe(5);
    expect((await (await ler("?situacao=falhou")).json()).paginacao.total).toBe(0);
    expect((await (await ler("?porPagina=100")).json()).paginacao.total).toBe(25);
  });

  it("leitura recebe 403; filtro desconhecido e página zero, 400", async () => {
    await popular();
    falsas.entrarComo("leitura");
    expect((await ler()).status).toBe(403);
    falsas.entrarComo("dono");
    expect((await ler("?canal=sms")).status).toBe(400);
    expect((await ler("?pagina=0")).status).toBe(400);
    expect((await ler("?texto=x")).status).toBe(400);
  });
});
