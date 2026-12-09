import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { usarDependencias } from "@/server/dependencias";
import { usarDependenciasDaEntrada } from "@/server/entrada/dependencias";
import { criarFalsasDaEntrada, type FalsasDaEntrada } from "@/server/entrada/testes/falsas";
import { hashDoToken } from "@/server/token";
import {
  comParametros,
  criarFalsas,
  ESCRITORIO_A,
  ORIGEM,
  type Falsas,
} from "@/server/testes/falsas";
import { GET, POST } from "./route";

let base: Falsas;
let entrada: FalsasDaEntrada;

const TOKEN = "A".repeat(43);
const CLIENTE = "33333333-3333-4333-8333-333333333333";
const parametros = (token = TOKEN) => comParametros({ token });
const xml = '<?xml version="1.0"?><nota><valor>10.00</valor></nota>';

function semearLink(campos: Partial<{ expiraEm: string; revogadoEm: string | null }> = {}) {
  entrada.dados.links.push({
    id: "44444444-4444-4444-8444-444444444444",
    escritorioId: ESCRITORIO_A,
    clienteId: CLIENTE,
    tokenHash: hashDoToken(TOKEN),
    criadoPor: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    expiraEm: campos.expiraEm ?? "2026-12-24T12:00:00.000Z",
    revogadoEm: campos.revogadoEm ?? null,
    criadoEm: "2026-11-24T10:00:00.000Z",
  });
}

beforeEach(() => {
  base = criarFalsas();
  entrada = criarFalsasDaEntrada(base);
  usarDependencias(base);
  usarDependenciasDaEntrada(entrada);
  base.entrarComo("dono"); // só para existir o escritório de teste; a rota pública ignora a sessão
  base.entrarComo(null);
});
afterEach(() => {
  usarDependencias(null);
  usarDependenciasDaEntrada(null);
});

function enviar(
  arquivos: [string, string][],
  opcoes: { turnstile?: string | null; token?: string; ip?: string } = {},
) {
  const form = new FormData();
  for (const [nome, conteudo] of arquivos) form.append("arquivos", new File([conteudo], nome));
  const cabecalhos: Record<string, string> = {
    origin: ORIGEM,
    "x-real-ip": opcoes.ip ?? "203.0.113.5",
  };
  if (opcoes.turnstile !== null) cabecalhos["x-turnstile"] = opcoes.turnstile ?? "turnstile-bom";
  return POST(
    new Request(`${ORIGEM}/api/v1/publico/envios/${opcoes.token ?? TOKEN}`, {
      method: "POST",
      headers: cabecalhos,
      body: form,
    }),
    parametros(opcoes.token),
  );
}

/** Status e corpo sem o id da requisição, que muda a cada chamada. */
async function resumo(r: Response) {
  const { erro, dados } = await r.json();
  if (erro) delete erro.idRequisicao;
  return [r.status, { erro, dados }];
}

const consultar = (token = TOKEN) =>
  GET(
    new Request(`${ORIGEM}/api/v1/publico/envios/${token}`, {
      headers: { "x-real-ip": "203.0.113.5" },
    }),
    parametros(token),
  );

describe("GET /api/v1/publico/envios/[token]", () => {
  it("link válido mostra o escritório e até quando vale, sem expor o token", async () => {
    semearLink();
    const resposta = await consultar();
    expect(resposta.status).toBe(200);
    const { dados } = await resposta.json();
    expect(dados.validoAte).toBe("2026-12-24T12:00:00.000Z");
    expect(dados.escritorio.nome).toBeTruthy();
    expect(JSON.stringify(dados)).not.toContain(TOKEN);
  });

  it("vencido, revogado, inexistente e torto respondem exatamente a mesma coisa", async () => {
    semearLink({ expiraEm: "2026-11-24T11:00:00.000Z" });
    const vencido = await consultar();
    entrada.dados.links.length = 0;
    semearLink({ revogadoEm: "2026-11-24T11:00:00.000Z" });
    const revogado = await consultar();
    entrada.dados.links.length = 0;
    const inexistente = await consultar();
    const torto = await consultar("curto");

    const corpos = await Promise.all([vencido, revogado, inexistente, torto].map(resumo));
    expect(corpos[0]![0]).toBe(404);
    for (const c of corpos) expect(c).toEqual(corpos[0]);
  });
});

describe("POST /api/v1/publico/envios/[token]", () => {
  it("recebe os arquivos, cria o lote de origem link e põe na fila (202)", async () => {
    semearLink();
    const resposta = await enviar([
      ["a.xml", xml],
      ["b.zip", "PK-falso"],
    ]);
    expect(resposta.status).toBe(202);
    expect((await resposta.json()).dados).toEqual({ recebidos: 2 });
    expect(entrada.dados.lotesRecebidos).toHaveLength(1);
    expect(entrada.dados.lotesRecebidos[0]).toMatchObject({
      escritorioId: ESCRITORIO_A,
      origem: "link",
      linkEnvioId: "44444444-4444-4444-8444-444444444444",
    });
    expect(entrada.dados.filaDeLotes).toHaveLength(1);
    expect(entrada.armazenados.size).toBe(2);
  });

  it("sem Turnstile válido recusa (400) antes de olhar o token e não grava nada", async () => {
    semearLink();
    const ruim = await enviar([["a.xml", xml]], { turnstile: "token-falso" });
    expect(ruim.status).toBe(400);
    const faltando = await enviar([["a.xml", xml]], { turnstile: null });
    expect(faltando.status).toBe(400);
    expect(entrada.armazenados.size).toBe(0);
  });

  it("sem Turnstile válido recusa sem ler o corpo: quem não resolveu o desafio não faz o servidor ler 20 MB", async () => {
    semearLink();
    let lido = false;
    const corpo = new ReadableStream<Uint8Array>(
      {
        pull(controle) {
          lido = true;
          controle.enqueue(new TextEncoder().encode("x".repeat(1024)));
          controle.close();
        },
      },
      // Sem fila: o pull só roda se alguém ler o corpo.
      { highWaterMark: 0 },
    );
    const r = await POST(
      new Request(`${ORIGEM}/api/v1/publico/envios/${TOKEN}`, {
        method: "POST",
        headers: {
          origin: ORIGEM,
          "x-real-ip": "203.0.113.5",
          "x-turnstile": "token-falso",
          "content-type": "multipart/form-data; boundary=x",
        },
        body: corpo,
        duplex: "half",
      } as RequestInit),
      parametros(),
    );
    expect(r.status).toBe(400);
    expect((await r.json()).erro.detalhes).toEqual([
      { campo: "tokenTurnstile", codigo: "invalido" },
    ]);
    expect(lido).toBe(false);
  });

  it("o token do Turnstile no formulário não vale mais: campo de texto extra é recusado", async () => {
    semearLink();
    const form = new FormData();
    form.set("tokenTurnstile", "turnstile-bom");
    form.append("arquivos", new File([xml], "a.xml"));
    const r = await POST(
      new Request(`${ORIGEM}/api/v1/publico/envios/${TOKEN}`, {
        method: "POST",
        headers: { origin: ORIGEM, "x-real-ip": "203.0.113.5" },
        body: form,
      }),
      parametros(),
    );
    expect(r.status).toBe(400);
    expect(entrada.armazenados.size).toBe(0);
  });

  it("com Turnstile ruim, token existente e inexistente dão a mesma resposta", async () => {
    semearLink();
    const existente = await enviar([["a.xml", xml]], { turnstile: "token-falso" });
    const outro = await enviar([["a.xml", xml]], {
      turnstile: "token-falso",
      token: "B".repeat(43),
    });
    expect(await resumo(existente)).toEqual(await resumo(outro));
  });

  it("link vencido, revogado ou desconhecido responde 404 igual e não grava nada", async () => {
    semearLink({ expiraEm: "2026-11-24T11:59:59.000Z" });
    const vencido = await enviar([["a.xml", xml]]);
    entrada.dados.links.length = 0;
    semearLink({ revogadoEm: "2026-11-24T11:00:00.000Z" });
    const revogado = await enviar([["a.xml", xml]]);
    entrada.dados.links.length = 0;
    const desconhecido = await enviar([["a.xml", xml]]);
    for (const r of [vencido, revogado, desconhecido]) expect(r.status).toBe(404);
    const [a, b, c] = await Promise.all([vencido, revogado, desconhecido].map(resumo));
    expect(b).toEqual(a);
    expect(c).toEqual(a);
    expect(entrada.armazenados.size).toBe(0);
    expect(entrada.dados.lotesRecebidos).toHaveLength(0);
  });

  it("só .xml e .zip: PDF, imagem e arquivo vazio são recusados (400) sem gravar nenhum", async () => {
    semearLink();
    const pdf = await enviar([
      ["a.xml", xml],
      ["contrato.pdf", "%PDF"],
    ]);
    expect(pdf.status).toBe(400);
    const vazio = await enviar([["a.xml", ""]]);
    expect(vazio.status).toBe(400);
    expect(entrada.armazenados.size).toBe(0);
    expect(entrada.dados.lotesRecebidos).toHaveLength(0);
  });

  it("sem arquivo nenhum responde 400", async () => {
    semearLink();
    expect((await enviar([])).status).toBe(400);
  });

  it("o mesmo IP passa do limite por hora e recebe 429", async () => {
    semearLink();
    let ultimo = 0;
    for (let i = 0; i < 21; i++)
      ultimo = (await enviar([["a.xml", xml]], { ip: "203.0.113.77" })).status;
    expect(ultimo).toBe(429);
  });

  it("cada arquivo gasta uma unidade do limite diário do link (500)", async () => {
    semearLink();
    base.contadores.set("envio_link:44444444-4444-4444-8444-444444444444", 499);
    const resposta = await enviar([
      ["a.xml", xml],
      ["b.xml", xml],
    ]);
    expect(resposta.status).toBe(429);
    expect(entrada.armazenados.size).toBe(0);
  });

  it("não deixa o token nos logs", async () => {
    semearLink();
    await enviar([["a.xml", xml]]);
    await consultar();
    expect(base.linhasDeLog.join("\n")).not.toContain(TOKEN);
  });
});
