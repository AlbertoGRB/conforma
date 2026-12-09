import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { usarDependencias } from "@/server/dependencias";
import { usarDependenciasDaEntrada } from "@/server/entrada/dependencias";
import { criarFalsasDaEntrada, type FalsasDaEntrada } from "@/server/entrada/testes/falsas";
import { hashDoToken } from "@/server/token";
import {
  comParametros,
  criarFalsas,
  ESCRITORIO_A,
  ESCRITORIO_B,
  ORIGEM,
  requisicao,
  type Falsas,
} from "@/server/testes/falsas";
import { GET as listar, POST as criar } from "../clientes/[id]/links-envio/route";
import { GET as xml } from "../notas/[id]/xml/route";
import { DELETE as revogar } from "./[id]/route";

let base: Falsas;
let entrada: FalsasDaEntrada;
beforeEach(() => {
  base = criarFalsas();
  entrada = criarFalsasDaEntrada(base);
  usarDependencias(base);
  usarDependenciasDaEntrada(entrada);
});
afterEach(() => {
  usarDependencias(null);
  usarDependenciasDaEntrada(null);
});

const CLIENTE_DE_B = "55555555-5555-4555-8555-555555555555";
function novoCliente(escritorioId = ESCRITORIO_A): string {
  const id = crypto.randomUUID();
  base.dados.clientes.push({
    id,
    escritorioId,
    cnpj: "11222333000181",
    razaoSocial: "Empresa Ficticia Ltda",
    nomeFantasia: null,
    uf: null,
    municipio: null,
    regime: null,
    responsavelId: null,
    situacao: "ativo",
    origem: "manual",
    criadoEm: "2026-11-24T10:00:00.000Z",
    atualizadoEm: "2026-11-24T10:00:00.000Z",
  } as never);
  return id;
}
const criarLink = (clienteId: string, corpo: unknown = { validadeDias: 10 }) =>
  criar(
    requisicao(`/api/v1/clientes/${clienteId}/links-envio`, { metodo: "POST", corpo }),
    comParametros({ id: clienteId }),
  );

describe("links de envio", () => {
  it("cria o link: o token aparece só na resposta e o banco guarda só o hash", async () => {
    base.entrarComo("analista");
    const clienteId = novoCliente();
    const resposta = await criarLink(clienteId);
    expect(resposta.status).toBe(201);
    const { dados } = await resposta.json();
    expect(dados.link).toMatchObject({
      clienteId,
      situacao: "ativo",
      expiraEm: "2026-12-04T12:00:00.000Z",
    });
    const token = dados.url.split("/").pop() as string;
    expect(dados.url.startsWith(ORIGEM)).toBe(true);
    const guardado = entrada.dados.links[0]!;
    expect(guardado.tokenHash).toBe(hashDoToken(token));
    expect(JSON.stringify(guardado)).not.toContain(token);
    expect(JSON.stringify(dados.link)).not.toContain(token);
  });

  it("a listagem nunca devolve o token nem o hash", async () => {
    base.entrarComo("dono");
    const clienteId = novoCliente();
    const { dados } = await (await criarLink(clienteId)).json();
    const token = dados.url.split("/").pop() as string;
    const resposta = await listar(
      requisicao(`/api/v1/clientes/${clienteId}/links-envio`),
      comParametros({ id: clienteId }),
    );
    const texto = JSON.stringify(await resposta.json());
    expect(texto).not.toContain(token);
    expect(texto).not.toContain(hashDoToken(token));
  });

  it("validade só de 5, 10 ou 30 dias", async () => {
    base.entrarComo("analista");
    const clienteId = novoCliente();
    expect((await criarLink(clienteId, { validadeDias: 7 })).status).toBe(400);
    expect((await criarLink(clienteId, { validadeDias: 30 })).status).toBe(201);
  });

  it("cliente de outro escritório responde 404 e leitura responde 403", async () => {
    base.entrarComo("analista");
    const doOutro = novoCliente(ESCRITORIO_B);
    expect((await criarLink(doOutro)).status).toBe(404);
    expect((await criarLink(CLIENTE_DE_B)).status).toBe(404);
    base.entrarComo("leitura");
    expect((await criarLink(novoCliente())).status).toBe(403);
    expect(entrada.dados.links).toHaveLength(0);
  });

  it("revogar marca o link e a página pública deixa de aceitá-lo", async () => {
    base.entrarComo("analista");
    const clienteId = novoCliente();
    const { dados } = await (await criarLink(clienteId)).json();
    const id = dados.link.id as string;
    const resposta = await revogar(
      requisicao(`/api/v1/links-envio/${id}`, { metodo: "DELETE" }),
      comParametros({ id }),
    );
    expect(resposta.status).toBe(204);
    expect(entrada.dados.links[0]!.revogadoEm).not.toBeNull();
    const segunda = await revogar(
      requisicao(`/api/v1/links-envio/${id}`, { metodo: "DELETE" }),
      comParametros({ id }),
    );
    expect(segunda.status).toBe(404);
  });

  it("não revoga link de outro escritório", async () => {
    base.entrarComo("dono");
    entrada.dados.links.push({
      id: "66666666-6666-4666-8666-666666666666",
      escritorioId: ESCRITORIO_B,
      clienteId: CLIENTE_DE_B,
      tokenHash: "x",
      criadoPor: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      expiraEm: "2026-12-24T12:00:00.000Z",
      revogadoEm: null,
      criadoEm: "2026-11-24T10:00:00.000Z",
    });
    const id = "66666666-6666-4666-8666-666666666666";
    const resposta = await revogar(
      requisicao(`/api/v1/links-envio/${id}`, { metodo: "DELETE" }),
      comParametros({ id }),
    );
    expect(resposta.status).toBe(404);
    expect(entrada.dados.links[0]!.revogadoEm).toBeNull();
  });
});

describe("GET /api/v1/notas/[id]/xml", () => {
  const NOTA = "77777777-7777-4777-8777-777777777777";
  const pedir = () => xml(requisicao(`/api/v1/notas/${NOTA}/xml`), comParametros({ id: NOTA }));

  it("devolve uma URL assinada de 60 s e registra quem baixou", async () => {
    base.entrarComo("analista");
    entrada.dados.notas.push({
      id: NOTA,
      escritorioId: ESCRITORIO_A,
      caminhoXml: `${ESCRITORIO_A}/n.xml`,
      xmlApagado: false,
    });
    const resposta = await pedir();
    expect(resposta.status).toBe(200);
    const { dados } = await resposta.json();
    expect(dados.expiraEm).toBe("2026-11-24T12:01:00.000Z");
    expect(entrada.urlsAssinadas).toEqual([{ caminho: `${ESCRITORIO_A}/n.xml`, segundos: 60 }]);
    expect(entrada.dados.trilhaDeXml).toHaveLength(1);
  });

  it("leitura recebe 403 e não gera URL nem trilha", async () => {
    base.entrarComo("leitura");
    entrada.dados.notas.push({
      id: NOTA,
      escritorioId: ESCRITORIO_A,
      caminhoXml: "x.xml",
      xmlApagado: false,
    });
    expect((await pedir()).status).toBe(403);
    expect(entrada.urlsAssinadas).toHaveLength(0);
    expect(entrada.dados.trilhaDeXml).toHaveLength(0);
  });

  it("nota de outro escritório responde 404", async () => {
    base.entrarComo("dono");
    entrada.dados.notas.push({
      id: NOTA,
      escritorioId: ESCRITORIO_B,
      caminhoXml: "x.xml",
      xmlApagado: false,
    });
    expect((await pedir()).status).toBe(404);
    expect(entrada.urlsAssinadas).toHaveLength(0);
  });

  it("XML já apagado pela retenção responde 422 XML_APAGADO", async () => {
    base.entrarComo("dono");
    entrada.dados.notas.push({
      id: NOTA,
      escritorioId: ESCRITORIO_A,
      caminhoXml: null,
      xmlApagado: true,
    });
    const resposta = await pedir();
    expect(resposta.status).toBe(422);
    expect((await resposta.json()).erro.detalhes).toEqual([
      { campo: "xml", codigo: "XML_APAGADO" },
    ]);
  });
});
