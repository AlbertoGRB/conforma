import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET as eu } from "@/app/api/v1/eu/route";
import { PATCH as trocarSenha } from "@/app/api/v1/eu/senha/route";
import { POST as criarEscritorio } from "@/app/api/v1/escritorios/route";
import { POST as aceitar } from "@/app/api/v1/termos/aceites/route";
import { usarDependencias } from "@/server/dependencias";
import { VERSOES_VIGENTES } from "@/server/servicos/escritorio";
import {
  comParametros,
  criarFalsas,
  ESCRITORIO_A,
  ORIGEM,
  requisicao,
  type Falsas,
} from "@/server/testes/falsas";
import { GET, PATCH } from "./route";
import { PUT as enviarLogo } from "./logo/route";

let falsas: Falsas;
beforeEach(() => {
  falsas = criarFalsas();
  usarDependencias(falsas);
});
afterEach(() => usarDependencias(null));

const nada = comParametros({});
const aceites = (versao = VERSOES_VIGENTES.termos) =>
  (["termos", "privacidade", "dpa"] as const).map((documento) => ({ documento, versao }));
const novoEscritorio = {
  cnpj: "11.222.333/0001-81",
  nome: "Contábil Aurora Ltda",
  nomeFantasia: "Aurora",
  nomeExibicao: "Dona Teste",
  aceites: aceites(),
};
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

function envioDeLogo(conteudo: BlobPart, nome = "logo.png", tipo = "image/png") {
  const formulario = new FormData();
  formulario.set("arquivo", new File([conteudo], nome, { type: tipo }));
  return new Request(`${ORIGEM}/api/v1/escritorio/logo`, {
    method: "PUT",
    headers: { origin: ORIGEM },
    body: formulario,
  });
}

describe("GET /api/v1/eu", () => {
  it("devolve a pessoa, o escritório, o papel e os aceites pendentes", async () => {
    falsas.entrarComo("analista");
    const { dados } = await (await eu(requisicao("/api/v1/eu"), nada)).json();
    expect(dados.usuario).toMatchObject({ email: "analista@exemplo.test" });
    expect(dados.papel).toBe("analista");
    expect(dados.escritorio).toMatchObject({ id: ESCRITORIO_A, logoUrl: null });
    expect(dados.aceitesPendentes).toEqual(["termos", "privacidade", "dpa"]);
  });

  it("quem ainda não tem escritório recebe escritorio e papel nulos", async () => {
    falsas.estado.usuario = { id: "u1", email: "nova@exemplo.test", nome: "Nova" };
    const { dados } = await (await eu(requisicao("/api/v1/eu"), nada)).json();
    expect(dados.escritorio).toBeNull();
    expect(dados.papel).toBeNull();
  });
});

describe("PATCH /api/v1/eu/senha", () => {
  it("troca a senha de quem está na sessão (204)", async () => {
    falsas.estado.usuario = { id: "u1", email: "nova@exemplo.test", nome: "Nova" };
    const resposta = await trocarSenha(
      requisicao("/api/v1/eu/senha", { metodo: "PATCH", corpo: { senha: "outra-senha-boa-1" } }),
      nada,
    );
    expect(resposta.status).toBe(204);
    expect(falsas.autenticacao.trocarSenha).toHaveBeenCalledWith("outra-senha-boa-1");
  });
});

describe("POST /api/v1/escritorios", () => {
  const criar = (corpo: unknown) =>
    criarEscritorio(requisicao("/api/v1/escritorios", { metodo: "POST", corpo }), nada);

  beforeEach(() => {
    falsas.estado.usuario = { id: "u1", email: "nova@exemplo.test", nome: "Nova" };
  });

  it("cria o escritório com o CNPJ normalizado, grava os aceites e devolve Escritorio (201)", async () => {
    const resposta = await criar(novoEscritorio);
    expect(resposta.status).toBe(201);
    const { dados } = await resposta.json();
    expect(dados).toMatchObject({
      cnpj: "11222333000181",
      nome: "Contábil Aurora Ltda",
      nomeFantasia: "Aurora",
      logoUrl: null,
    });
    expect(falsas.dados.aceites).toHaveLength(3);
    expect(falsas.dados.aceites.every((a) => a.usuarioId === "u1")).toBe(true);
  });

  it("recusa CNPJ com dígito errado, numérico ou alfanumérico, antes de qualquer gravação", async () => {
    for (const cnpj of ["11222333000182", "12ABC34501DE36"]) {
      const resposta = await criar({ ...novoEscritorio, cnpj });
      expect(resposta.status).toBe(400);
      expect((await resposta.json()).erro.detalhes).toEqual([
        { campo: "cnpj", codigo: "cnpj_invalido" },
      ]);
    }
    expect(falsas.dados.escritorios).toHaveLength(0);
  });

  it("aceita CNPJ alfanumérico válido", async () => {
    const resposta = await criar({ ...novoEscritorio, cnpj: "12abc34501de35" });
    expect(resposta.status).toBe(201);
    expect((await resposta.json()).dados.cnpj).toBe("12ABC34501DE35");
  });

  it("exige os três documentos na versão vigente", async () => {
    expect((await criar({ ...novoEscritorio, aceites: aceites().slice(0, 2) })).status).toBe(400);
    const velha = await criar({ ...novoEscritorio, aceites: aceites("2020-01-01") });
    expect(velha.status).toBe(422);
    expect(falsas.dados.escritorios).toHaveLength(0);
  });

  it("quem já tem escritório não cria outro (422)", async () => {
    falsas.entrarComo("dono");
    expect((await criar(novoEscritorio)).status).toBe(422);
  });
});

describe("GET e PATCH /api/v1/escritorio", () => {
  it("qualquer membro lê", async () => {
    for (const papel of ["dono", "analista", "leitura"] as const) {
      falsas.entrarComo(papel);
      const resposta = await GET(requisicao("/api/v1/escritorio"), nada);
      expect(resposta.status).toBe(200);
      expect((await resposta.json()).dados.id).toBe(ESCRITORIO_A);
    }
  });

  it("só o dono altera: analista e leitura levam 403", async () => {
    const mudar = () =>
      PATCH(
        requisicao("/api/v1/escritorio", { metodo: "PATCH", corpo: { corMarca: "#112233" } }),
        nada,
      );
    falsas.entrarComo("analista");
    expect((await mudar()).status).toBe(403);
    falsas.entrarComo("leitura");
    expect((await mudar()).status).toBe(403);
    falsas.entrarComo("dono");
    const resposta = await mudar();
    expect(resposta.status).toBe(200);
    expect((await resposta.json()).dados.corMarca).toBe("#112233");
  });

  it("400 para cor inválida e para campo desconhecido", async () => {
    falsas.entrarComo("dono");
    const cor = await PATCH(
      requisicao("/api/v1/escritorio", { metodo: "PATCH", corpo: { corMarca: "azul" } }),
      nada,
    );
    expect(cor.status).toBe(400);
    const extra = await PATCH(
      requisicao("/api/v1/escritorio", { metodo: "PATCH", corpo: { cnpj: "00000000000191" } }),
      nada,
    );
    expect(extra.status).toBe(400);
  });
});

describe("PUT /api/v1/escritorio/logo", () => {
  it("o dono envia PNG e recebe a URL assinada", async () => {
    falsas.entrarComo("dono");
    const resposta = await enviarLogo(envioDeLogo(PNG), nada);
    expect(resposta.status).toBe(200);
    const { dados } = await resposta.json();
    expect(dados.logoUrl).toBe(`https://armazenamento.test/assinada/${ESCRITORIO_A}/logo.png`);
  });

  it("aceita JPG e SVG limpo", async () => {
    falsas.entrarComo("dono");
    const jpg = await enviarLogo(
      envioDeLogo(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]), "a.jpg", "image/jpeg"),
      nada,
    );
    expect(jpg.status).toBe(200);
    const svg = await enviarLogo(
      envioDeLogo(
        '<svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1"/></svg>',
        "a.svg",
        "image/svg+xml",
      ),
      nada,
    );
    expect(svg.status).toBe(200);
  });

  it("recusa SVG com script, mesmo declarado como imagem", async () => {
    falsas.entrarComo("dono");
    const resposta = await enviarLogo(
      envioDeLogo(
        '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
        "a.svg",
        "image/svg+xml",
      ),
      nada,
    );
    expect(resposta.status).toBe(400);
  });

  it("recusa arquivo que não é imagem, mesmo com nome e tipo de PNG", async () => {
    falsas.entrarComo("dono");
    const resposta = await enviarLogo(
      envioDeLogo("MZ nao sou imagem", "logo.png", "image/png"),
      nada,
    );
    expect(resposta.status).toBe(400);
    expect((await resposta.json()).erro.detalhes[0]).toEqual({
      campo: "arquivo",
      codigo: "tipo_invalido",
    });
  });

  it("413 para arquivo acima de 1 MB", async () => {
    falsas.entrarComo("dono");
    const grande = new Uint8Array(1024 * 1024 + 20_000);
    grande.set(PNG);
    expect((await enviarLogo(envioDeLogo(grande), nada)).status).toBe(413);
  });

  it("400 sem o campo arquivo", async () => {
    falsas.entrarComo("dono");
    const formulario = new FormData();
    formulario.set("outro", "x");
    const resposta = await enviarLogo(
      new Request(`${ORIGEM}/api/v1/escritorio/logo`, {
        method: "PUT",
        headers: { origin: ORIGEM },
        body: formulario,
      }),
      nada,
    );
    expect(resposta.status).toBe(400);
  });

  it("analista e leitura levam 403", async () => {
    falsas.entrarComo("analista");
    expect((await enviarLogo(envioDeLogo(PNG), nada)).status).toBe(403);
    falsas.entrarComo("leitura");
    expect((await enviarLogo(envioDeLogo(PNG), nada)).status).toBe(403);
  });
});

describe("POST /api/v1/termos/aceites", () => {
  const registrar = (corpo: unknown) =>
    aceitar(requisicao("/api/v1/termos/aceites", { metodo: "POST", corpo }), nada);

  it("analista e leitura não aceitam em nome do escritório (403) e nada é gravado", async () => {
    for (const papel of ["analista", "leitura"] as const) {
      falsas.entrarComo(papel);
      expect((await registrar({ documentos: aceites() })).status).toBe(403);
    }
    expect(falsas.dados.aceites).toHaveLength(0);
  });

  it("o aceite do dono tira a pendência de todos os papéis do escritório", async () => {
    falsas.entrarComo("dono");
    expect((await registrar({ documentos: aceites() })).status).toBe(201);
    for (const papel of ["dono", "analista", "leitura"] as const) {
      falsas.entrarComo(papel);
      const { dados } = await (await eu(requisicao("/api/v1/eu"), nada)).json();
      expect(dados.aceitesPendentes).toEqual([]);
    }
  });

  it("sem aceite do dono, todos os papéis seguem com os três pendentes", async () => {
    falsas.entrarComo("dono");
    for (const papel of ["dono", "analista", "leitura"] as const) {
      falsas.entrarComo(papel);
      const { dados } = await (await eu(requisicao("/api/v1/eu"), nada)).json();
      expect(dados.aceitesPendentes).toEqual(["termos", "privacidade", "dpa"]);
    }
  });

  it("aceite de quem já não é dono não vale", async () => {
    falsas.entrarComo("dono");
    await registrar({ documentos: aceites() });
    const dono = falsas.dados.membros.find((m) => m.papel === "dono")!;
    dono.papel = "analista";
    falsas.entrarComo("leitura");
    const { dados } = await (await eu(requisicao("/api/v1/eu"), nada)).json();
    expect(dados.aceitesPendentes).toHaveLength(3);
  });

  it("registra o aceite na versão vigente e some dos pendentes (201)", async () => {
    falsas.entrarComo("dono");
    const resposta = await registrar({ documentos: aceites() });
    expect(resposta.status).toBe(201);
    expect(falsas.dados.aceites).toHaveLength(3);
    const { dados } = await (await eu(requisicao("/api/v1/eu"), nada)).json();
    expect(dados.aceitesPendentes).toEqual([]);
  });

  it("aceitar de novo não duplica", async () => {
    falsas.entrarComo("dono");
    await registrar({ documentos: aceites() });
    await registrar({ documentos: aceites() });
    expect(falsas.dados.aceites).toHaveLength(3);
  });

  it("recusa versão que não é a vigente (422) e corpo vazio (400)", async () => {
    falsas.entrarComo("dono");
    expect((await registrar({ documentos: aceites("1999-01-01") })).status).toBe(422);
    expect((await registrar({ documentos: [] })).status).toBe(400);
  });
});
