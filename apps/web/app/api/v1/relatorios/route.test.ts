import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { usarDependencias } from "@/server/dependencias";
import { usarDependenciasDaIa } from "@/server/ia/dependencias";
import { criarFalsasDaIa } from "@/server/ia/testes/falsas";
import { usarDependenciasDoRelatorio } from "@/server/relatorio/dependencias";
import { criarFalsasDoRelatorio, type FalsasDoRelatorio } from "@/server/relatorio/testes/falsas";
import {
  comParametros,
  criarFalsas,
  ESCRITORIO_A,
  ESCRITORIO_B,
  requisicao,
  type Falsas,
} from "@/server/testes/falsas";
import { POST as gerar } from "./[id]/gerar/route";
import { GET as baixar } from "./[id]/pdf/route";
import { DELETE, GET as detalhe, PATCH } from "./[id]/route";
import { GET, POST } from "./route";

const CLIENTE = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const corpoBase = { clienteId: CLIENTE, competencia: "2026-10" };

let base: Falsas;
let r: FalsasDoRelatorio;
beforeEach(() => {
  base = criarFalsas();
  base.entrarComo("dono", ESCRITORIO_A);
  base.dados.clientes.push({
    id: CLIENTE,
    escritorioId: ESCRITORIO_A,
    cnpj: "12345678000190",
    razaoSocial: "Padaria Fictícia Ltda",
    nomeFantasia: null,
    regime: "simples",
    enquadramento: "simples",
    uf: null,
    municipioIbge: null,
    situacaoCadastral: null,
    situacao: "ativo",
    responsavelId: null,
    origem: "manual",
    criadoEm: "2026-01-01T00:00:00Z",
    atualizadoEm: "2026-01-01T00:00:00Z",
  });
  r = criarFalsasDoRelatorio();
  usarDependencias(base);
  usarDependenciasDoRelatorio(r);
  const ia = criarFalsasDaIa();
  ia.estado.config = { ligada: false, tom: "proximo" };
  usarDependenciasDaIa(ia);
});
afterEach(() => {
  usarDependencias(null);
  usarDependenciasDoRelatorio(null);
  usarDependenciasDaIa(null);
});

const nada = comParametros({});
const criar = (corpo: unknown = corpoBase) =>
  POST(requisicao("/api/v1/relatorios", { metodo: "POST", corpo }), nada);
async function criarUm(): Promise<string> {
  return (await (await criar()).json()).dados.id as string;
}
const comId = (id: string) => comParametros({ id });
const url = (id: string, sufixo = "") => `/api/v1/relatorios/${id}${sufixo}`;
const ID_QUALQUER = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

describe("papéis", () => {
  it("leitura recebe 403 em todas as rotas", async () => {
    const id = await criarUm();
    base.entrarComo("leitura");
    const respostas = [
      await GET(requisicao("/api/v1/relatorios"), nada),
      await criar(),
      await detalhe(requisicao(url(id)), comId(id)),
      await PATCH(requisicao(url(id), { metodo: "PATCH", corpo: { recado: "x" } }), comId(id)),
      await gerar(
        requisicao(url(id, "/gerar"), { metodo: "POST", corpo: { recadoRevisado: true } }),
        comId(id),
      ),
      await baixar(requisicao(url(id, "/pdf")), comId(id)),
      await DELETE(requisicao(url(id), { metodo: "DELETE" }), comId(id)),
    ];
    expect(respostas.map((x) => x.status)).toEqual([403, 403, 403, 403, 403, 403, 403]);
  });

  it("sem sessão responde 401", async () => {
    base.entrarComo(null);
    expect((await GET(requisicao("/api/v1/relatorios"), nada)).status).toBe(401);
  });
});

describe("criar", () => {
  it("responde 201 e, na repetição, 200 com o mesmo rascunho", async () => {
    const primeira = await criar();
    expect(primeira.status).toBe(201);
    const id = (await primeira.json()).dados.id;
    const segunda = await criar();
    expect(segunda.status).toBe(200);
    expect((await segunda.json()).dados.id).toBe(id);
  });

  it("campo desconhecido e competência inválida são 400", async () => {
    expect((await criar({ ...corpoBase, cpf: "1" })).status).toBe(400);
    expect((await criar({ ...corpoBase, competencia: "2026-13" })).status).toBe(400);
    expect((await criar({ ...corpoBase, secoes: ["pendencias"] })).status).toBe(400);
  });

  it("cliente de outro escritório devolve 404", async () => {
    base.entrarComo("dono", ESCRITORIO_B);
    expect((await criar()).status).toBe(404);
  });

  it("conta suspensa recusa criar com CONTA_SUSPENSA", async () => {
    base.plano.situacao = "suspensa";
    const resposta = await criar();
    expect(resposta.status).toBe(422);
    expect((await resposta.json()).erro.detalhes[0].codigo).toBe("CONTA_SUSPENSA");
  });

  it("limita a criação por escritório (429 com Retry-After)", async () => {
    let barrado: Response | null = null;
    for (let i = 0; i < 125 && !barrado; i++) {
      const resposta = await criar();
      if (resposta.status === 429) barrado = resposta;
    }
    expect(barrado?.headers.get("retry-after")).not.toBeNull();
  });
});

describe("editar, gerar e baixar", () => {
  it("PATCH com campo extra é 400 e com CPF no recado é 422", async () => {
    const id = await criarUm();
    const editar = (corpo: unknown) =>
      PATCH(requisicao(url(id), { metodo: "PATCH", corpo }), comId(id));
    expect((await editar({ recado: "ok", extra: 1 })).status).toBe(400);
    const cpf = await editar({ recado: "CPF 123.456.789-09" });
    expect(cpf.status).toBe(422);
    expect((await cpf.json()).erro.detalhes[0].codigo).toBe("RECADO_COM_DADO_PESSOAL");
    expect((await editar({ recado: "Bom mês." })).status).toBe(200);
  });

  it("gerar sem recadoRevisado é 400; com ele é 202 e repetir devolve o mesmo estado", async () => {
    const id = await criarUm();
    const pedir = (corpo: unknown) =>
      gerar(requisicao(url(id, "/gerar"), { metodo: "POST", corpo }), comId(id));
    expect((await pedir({})).status).toBe(400);
    expect((await pedir({ recadoRevisado: false })).status).toBe(400);
    const um = await pedir({ recadoRevisado: true });
    expect(um.status).toBe(202);
    expect((await um.json()).dados.situacao).toBe("na_fila");
    expect((await (await pedir({ recadoRevisado: true })).json()).dados.situacao).toBe("na_fila");
  });

  it("rascunho vencido responde 422 RASCUNHO_VENCIDO", async () => {
    const id = await criarUm();
    r.estado.recusaAoPedir = "rascunho_vencido";
    const resposta = await gerar(
      requisicao(url(id, "/gerar"), { metodo: "POST", corpo: { recadoRevisado: true } }),
      comId(id),
    );
    expect(resposta.status).toBe(422);
    expect((await resposta.json()).erro.detalhes[0].codigo).toBe("RASCUNHO_VENCIDO");
  });

  it("conta suspensa recusa editar e gerar, mas o download do PDF pronto continua", async () => {
    const id = await criarUm();
    r.estado.relatorios[0]!.linha.situacao = "pronto";
    base.plano.situacao = "suspensa";
    const editar = await PATCH(
      requisicao(url(id), { metodo: "PATCH", corpo: { recado: "x" } }),
      comId(id),
    );
    expect(editar.status).toBe(422);
    const pedir = await gerar(
      requisicao(url(id, "/gerar"), { metodo: "POST", corpo: { recadoRevisado: true } }),
      comId(id),
    );
    expect(pedir.status).toBe(422);
    const pdf = await baixar(requisicao(url(id, "/pdf")), comId(id));
    expect(pdf.status).toBe(200);
    expect((await pdf.json()).dados.nomeDoArquivo).toBe("relatorio-12345678000190-2026-10.pdf");
  });

  it("relatório inexistente é 404 e id que não é UUID é 400", async () => {
    expect((await detalhe(requisicao(url(ID_QUALQUER)), comId(ID_QUALQUER))).status).toBe(404);
    expect((await detalhe(requisicao(url("x")), comId("x"))).status).toBe(400);
  });

  it("limita o download a 30 por minuto por pessoa", async () => {
    const id = await criarUm();
    r.estado.relatorios[0]!.linha.situacao = "pronto";
    for (let i = 0; i < 30; i++) {
      expect((await baixar(requisicao(url(id, "/pdf")), comId(id))).status).toBe(200);
    }
    expect((await baixar(requisicao(url(id, "/pdf")), comId(id))).status).toBe(429);
  });
});
