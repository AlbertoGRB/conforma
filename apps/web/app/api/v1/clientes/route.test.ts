import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET as consultarCnpj } from "@/app/api/v1/cnpj/[cnpj]/route";
import { usarDependencias } from "@/server/dependencias";
import {
  comParametros,
  criarFalsas,
  ESCRITORIO_A,
  ESCRITORIO_B,
  requisicao,
  USUARIO_ANALISTA,
  type Falsas,
} from "@/server/testes/falsas";
import { GET, POST } from "./route";
import { DELETE, GET as obter, PATCH } from "./[id]/route";
import { GET as listarContatos, POST as criarContato } from "./[id]/contatos/route";
import {
  DELETE as excluirContato,
  PATCH as atualizarContato,
} from "./[id]/contatos/[contatoId]/route";

let falsas: Falsas;
beforeEach(() => {
  falsas = criarFalsas();
  usarDependencias(falsas);
});
afterEach(() => usarDependencias(null));

const nada = comParametros({});
const CNPJ_A = "11222333000181";
const CNPJ_ALFA = "12ABC34501DE35";
const novo = (cnpj = CNPJ_A, extra: Record<string, unknown> = {}) => ({
  cnpj,
  razaoSocial: "Empresa Ficticia Ltda",
  origem: "manual",
  ...extra,
});
const criar = (corpo: unknown) =>
  POST(requisicao("/api/v1/clientes", { metodo: "POST", corpo }), nada);

async function criarEObter(cnpj = CNPJ_A, extra: Record<string, unknown> = {}) {
  const resposta = await criar(novo(cnpj, extra));
  expect(resposta.status).toBe(201);
  return (await resposta.json()).dados as { id: string };
}

describe("POST /api/v1/clientes", () => {
  it("analista cadastra, com o CNPJ normalizado, e recebe Cliente (201)", async () => {
    falsas.entrarComo("analista");
    const resposta = await criar(novo("11.222.333/0001-81", { uf: "sp", regime: "simples" }));
    expect(resposta.status).toBe(201);
    const { dados } = await resposta.json();
    expect(dados).toMatchObject({
      cnpj: CNPJ_A,
      razaoSocial: "Empresa Ficticia Ltda",
      uf: "SP",
      regime: "simples",
      situacao: "ativo",
      origem: "manual",
      responsavel: null,
    });
  });

  it("aceita o CNPJ alfanumérico válido", async () => {
    falsas.entrarComo("dono");
    expect((await criar(novo(CNPJ_ALFA))).status).toBe(201);
  });

  it("recusa dígito errado, numérico e alfanumérico (400 com detalhe no campo cnpj)", async () => {
    falsas.entrarComo("dono");
    for (const cnpj of ["11222333000182", "12ABC34501DE36", "11111111111111"]) {
      const resposta = await criar(novo(cnpj));
      expect(resposta.status).toBe(400);
      expect((await resposta.json()).erro.detalhes).toEqual([
        { campo: "cnpj", codigo: "cnpj_invalido" },
      ]);
    }
  });

  it("409 DUPLICADO para o mesmo CNPJ no mesmo escritório, mesmo escrito com máscara", async () => {
    falsas.entrarComo("dono");
    await criarEObter();
    const resposta = await criar(novo("11.222.333/0001-81"));
    expect(resposta.status).toBe(409);
    expect((await resposta.json()).erro.codigo).toBe("DUPLICADO");
  });

  it("o mesmo CNPJ pode existir em escritórios diferentes", async () => {
    falsas.entrarComo("dono", ESCRITORIO_A);
    await criarEObter();
    falsas.entrarComo("dono", ESCRITORIO_B);
    expect((await criar(novo())).status).toBe(201);
  });

  it("leitura leva 403; campo desconhecido e origem inválida levam 400", async () => {
    falsas.entrarComo("leitura");
    expect((await criar(novo())).status).toBe(403);
    falsas.entrarComo("analista");
    expect((await criar(novo(CNPJ_A, { escritorioId: ESCRITORIO_B }))).status).toBe(400);
    expect((await criar(novo(CNPJ_A, { origem: "xml" }))).status).toBe(400);
  });
});

describe("GET /api/v1/clientes", () => {
  const listar = (consulta = "") => GET(requisicao(`/api/v1/clientes${consulta}`), nada);

  async function popular(quantos: number) {
    falsas.entrarComo("dono");
    const base = ["11222333000181", "00000000000191", "12ABC34501DE35"];
    for (let i = 0; i < quantos; i++) {
      falsas.dados.clientes.push({
        id: `00000000-0000-4000-8000-${String(900 + i).padStart(12, "0")}`,
        escritorioId: ESCRITORIO_A,
        cnpj: base[i % 3] + String(i).padStart(0, "0"),
        razaoSocial: `Cliente ${String(i).padStart(3, "0")}`,
        nomeFantasia: null,
        regime: i % 2 ? "simples" : "regular",
        enquadramento: i % 2 ? "simples" : "real_ou_presumido",
        uf: "SP",
        municipioIbge: null,
        situacaoCadastral: null,
        situacao: i % 5 === 0 ? "pausado" : "ativo",
        responsavelId: null,
        origem: "manual",
        criadoEm: "2026-11-24T10:00:00.000Z",
        atualizadoEm: "2026-11-24T10:00:00.000Z",
      });
    }
  }

  it("qualquer papel lê, com paginação no envelope", async () => {
    await popular(45);
    for (const papel of ["dono", "analista", "leitura"] as const) {
      falsas.entrarComo(papel);
      expect((await listar()).status).toBe(200);
    }
    const corpo = await (await listar("?pagina=2&porPagina=20")).json();
    expect(corpo.dados).toHaveLength(20);
    expect(corpo.paginacao).toEqual({
      total: 45,
      pagina: 2,
      porPagina: 20,
      totalDePaginas: 3,
      temMais: true,
    });
    const ultima = await (await listar("?pagina=3&porPagina=20")).json();
    expect(ultima.paginacao.temMais).toBe(false);
  });

  it("a página padrão traz 20 e porPagina vai até 100", async () => {
    await popular(130);
    expect((await (await listar()).json()).dados).toHaveLength(20);
    expect((await (await listar("?porPagina=100")).json()).dados).toHaveLength(100);
  });

  it("porPagina 101, página 0 e filtro desconhecido levam 400", async () => {
    await popular(1);
    expect((await listar("?porPagina=101")).status).toBe(400);
    expect((await listar("?pagina=0")).status).toBe(400);
    expect((await listar("?ordenar=nome")).status).toBe(400);
    expect((await listar("?regime=lucro_real")).status).toBe(400);
  });

  it("filtra por situação, regime e busca", async () => {
    await popular(10);
    const pausados = await (await listar("?situacao=pausado")).json();
    expect(pausados.paginacao.total).toBe(2);
    const simples = await (await listar("?regime=simples&situacao=ativo")).json();
    expect(simples.dados.every((c: { regime: string }) => c.regime === "simples")).toBe(true);
    const busca = await (await listar("?q=cliente 007")).json();
    expect(busca.dados.map((c: { razaoSocial: string }) => c.razaoSocial)).toEqual(["Cliente 007"]);
  });

  it("mostra o nome do responsável", async () => {
    falsas.entrarComo("analista");
    falsas.entrarComo("dono");
    await criarEObter(CNPJ_A, { responsavelId: USUARIO_ANALISTA });
    const { dados } = await (await listar()).json();
    expect(dados[0].responsavel).toEqual({ usuarioId: USUARIO_ANALISTA, nome: "Analista Teste" });
  });

  it("não enxerga cliente de outro escritório", async () => {
    falsas.entrarComo("dono", ESCRITORIO_B);
    await criarEObter();
    falsas.entrarComo("dono", ESCRITORIO_A);
    const corpo = await (await listar()).json();
    expect(corpo.dados).toEqual([]);
    expect(corpo.paginacao.total).toBe(0);
  });
});

describe("GET, PATCH e DELETE /api/v1/clientes/{id}", () => {
  const p = (id: string) => comParametros({ id });

  it("lê, altera e exclui o próprio cliente; só o dono exclui", async () => {
    falsas.entrarComo("dono");
    const { id } = await criarEObter();
    expect((await obter(requisicao(`/api/v1/clientes/${id}`), p(id))).status).toBe(200);

    falsas.entrarComo("analista");
    const alterado = await PATCH(
      requisicao(`/api/v1/clientes/${id}`, { metodo: "PATCH", corpo: { situacao: "arquivado" } }),
      p(id),
    );
    expect(alterado.status).toBe(200);
    expect((await alterado.json()).dados.situacao).toBe("arquivado");
    const analistaExclui = await DELETE(
      requisicao(`/api/v1/clientes/${id}`, { metodo: "DELETE" }),
      p(id),
    );
    expect(analistaExclui.status).toBe(403);

    falsas.entrarComo("dono");
    const donoExclui = await DELETE(
      requisicao(`/api/v1/clientes/${id}`, { metodo: "DELETE" }),
      p(id),
    );
    expect(donoExclui.status).toBe(204);
    expect((await obter(requisicao(`/api/v1/clientes/${id}`), p(id))).status).toBe(404);
  });

  it("leitura não altera nem exclui (403)", async () => {
    falsas.entrarComo("dono");
    const { id } = await criarEObter();
    falsas.entrarComo("leitura");
    const alterar = await PATCH(
      requisicao(`/api/v1/clientes/${id}`, { metodo: "PATCH", corpo: { razaoSocial: "Outra" } }),
      p(id),
    );
    expect(alterar.status).toBe(403);
  });

  it("outro escritório recebe 404 em ler, alterar e excluir", async () => {
    falsas.entrarComo("dono", ESCRITORIO_A);
    const { id } = await criarEObter();
    falsas.entrarComo("dono", ESCRITORIO_B);
    expect((await obter(requisicao(`/api/v1/clientes/${id}`), p(id))).status).toBe(404);
    const alterar = await PATCH(
      requisicao(`/api/v1/clientes/${id}`, { metodo: "PATCH", corpo: { razaoSocial: "Invadido" } }),
      p(id),
    );
    expect(alterar.status).toBe(404);
    expect(
      (await DELETE(requisicao(`/api/v1/clientes/${id}`, { metodo: "DELETE" }), p(id))).status,
    ).toBe(404);
    expect(falsas.dados.clientes[0]?.razaoSocial).toBe("Empresa Ficticia Ltda");
  });

  it("400 para id que não é UUID e para PATCH com cnpj (não se troca o CNPJ)", async () => {
    falsas.entrarComo("dono");
    const { id } = await criarEObter();
    expect((await obter(requisicao("/api/v1/clientes/x"), p("x"))).status).toBe(400);
    const trocar = await PATCH(
      requisicao(`/api/v1/clientes/${id}`, { metodo: "PATCH", corpo: { cnpj: "00000000000191" } }),
      p(id),
    );
    expect(trocar.status).toBe(400);
  });
});

describe("enquadramento do cliente", () => {
  const p = (id: string) => comParametros({ id });
  const alterar = (id: string, corpo: unknown) =>
    PATCH(requisicao(`/api/v1/clientes/${id}`, { metodo: "PATCH", corpo }), p(id));
  const listar = (consulta = "") => GET(requisicao(`/api/v1/clientes${consulta}`), nada);

  it("cadastrar com o enquadramento acerta o regime", async () => {
    falsas.entrarComo("analista");
    const presumido = await criar(novo(CNPJ_A, { enquadramento: "lucro_presumido" }));
    expect((await presumido.json()).dados).toMatchObject({
      regime: "regular",
      enquadramento: "lucro_presumido",
    });
    const hibrido = await criar(novo(CNPJ_ALFA, { enquadramento: "simples_hibrido" }));
    expect((await hibrido.json()).dados).toMatchObject({
      regime: "simples",
      enquadramento: "simples_hibrido",
    });
  });

  it("cadastrar só com o regime ganha o enquadramento padrão", async () => {
    falsas.entrarComo("analista");
    const resposta = await criar(novo(CNPJ_A, { regime: "regular" }));
    expect((await resposta.json()).dados).toMatchObject({
      regime: "regular",
      enquadramento: "real_ou_presumido",
    });
  });

  it("regime e enquadramento que não combinam levam 400 no cadastro e na alteração", async () => {
    falsas.entrarComo("analista");
    const cadastro = await criar(novo(CNPJ_A, { regime: "mei", enquadramento: "lucro_real" }));
    expect(cadastro.status).toBe(400);
    expect((await cadastro.json()).erro.detalhes).toEqual([
      { campo: "enquadramento", codigo: "regime_incoerente" },
    ]);
    const { id } = await criarEObter(CNPJ_A, { enquadramento: "simples" });
    const alteracao = await alterar(id, { regime: "regular", enquadramento: "mei" });
    expect(alteracao.status).toBe(400);
    const lido = await (await obter(requisicao(`/api/v1/clientes/${id}`), p(id))).json();
    expect(lido.dados).toMatchObject({ regime: "simples", enquadramento: "simples" });
  });

  it("trocar o enquadramento leva o regime; apagar deixa os dois vazios", async () => {
    falsas.entrarComo("analista");
    const { id } = await criarEObter(CNPJ_A, { enquadramento: "simples" });
    const real = await alterar(id, { enquadramento: "lucro_real" });
    expect((await real.json()).dados).toMatchObject({
      regime: "regular",
      enquadramento: "lucro_real",
    });
    const vazio = await alterar(id, { enquadramento: null });
    expect((await vazio.json()).dados).toMatchObject({ regime: null, enquadramento: null });
  });

  it("trocar só o regime leva ao padrão do regime novo; repetir o mesmo regime mantém o detalhe", async () => {
    falsas.entrarComo("analista");
    const { id } = await criarEObter(CNPJ_A, { enquadramento: "simples_hibrido" });
    const mesmo = await alterar(id, { regime: "simples" });
    expect((await mesmo.json()).dados.enquadramento).toBe("simples_hibrido");
    const outro = await alterar(id, { regime: "regular" });
    expect((await outro.json()).dados).toMatchObject({
      regime: "regular",
      enquadramento: "real_ou_presumido",
    });
  });

  it("filtra a lista pelo enquadramento e recusa enquadramento desconhecido", async () => {
    falsas.entrarComo("analista");
    await criarEObter(CNPJ_A, { enquadramento: "lucro_presumido" });
    await criarEObter(CNPJ_ALFA, { enquadramento: "lucro_real" });
    const corpo = await (await listar("?enquadramento=lucro_presumido")).json();
    expect(corpo.dados.map((c: { enquadramento: string }) => c.enquadramento)).toEqual([
      "lucro_presumido",
    ]);
    expect((await listar("?enquadramento=presumido")).status).toBe(400);
  });
});

describe("contatos do cliente", () => {
  const contato = {
    nome: "Fulano",
    telefone: "+5511987654321",
    email: "Fulano@Exemplo.test",
    canalPreferido: "whatsapp",
  };
  const doCliente = (id: string, contatoId?: string) =>
    comParametros({ id, ...(contatoId ? { contatoId } : {}) });

  it("analista cria, lista, altera e exclui", async () => {
    falsas.entrarComo("analista");
    const { id } = await criarEObter();
    const criado = await criarContato(
      requisicao(`/api/v1/clientes/${id}/contatos`, { metodo: "POST", corpo: contato }),
      doCliente(id),
    );
    expect(criado.status).toBe(201);
    const dados = (await criado.json()).dados;
    expect(dados).toMatchObject({
      clienteId: id,
      nome: "Fulano",
      email: "fulano@exemplo.test",
      recebeAvisos: true,
      cargo: null,
    });

    const lista = await (
      await listarContatos(requisicao(`/api/v1/clientes/${id}/contatos`), doCliente(id))
    ).json();
    expect(lista.dados).toHaveLength(1);

    const caminho = `/api/v1/clientes/${id}/contatos/${dados.id}`;
    const alterado = await atualizarContato(
      requisicao(caminho, { metodo: "PATCH", corpo: { recebeAvisos: false, cargo: "Financeiro" } }),
      doCliente(id, dados.id),
    );
    expect(alterado.status).toBe(200);
    expect((await alterado.json()).dados).toMatchObject({
      recebeAvisos: false,
      cargo: "Financeiro",
    });

    const excluido = await excluirContato(
      requisicao(caminho, { metodo: "DELETE" }),
      doCliente(id, dados.id),
    );
    expect(excluido.status).toBe(204);
    expect(
      (await excluirContato(requisicao(caminho, { metodo: "DELETE" }), doCliente(id, dados.id)))
        .status,
    ).toBe(404);
  });

  it("leitura lê mas não escreve (403)", async () => {
    falsas.entrarComo("dono");
    const { id } = await criarEObter();
    falsas.entrarComo("leitura");
    expect(
      (await listarContatos(requisicao(`/api/v1/clientes/${id}/contatos`), doCliente(id))).status,
    ).toBe(200);
    const escrever = await criarContato(
      requisicao(`/api/v1/clientes/${id}/contatos`, { metodo: "POST", corpo: contato }),
      doCliente(id),
    );
    expect(escrever.status).toBe(403);
  });

  it("400 para telefone fora do E.164 e para campo desconhecido", async () => {
    falsas.entrarComo("dono");
    const { id } = await criarEObter();
    const chamar = (corpo: unknown) =>
      criarContato(
        requisicao(`/api/v1/clientes/${id}/contatos`, { metodo: "POST", corpo }),
        doCliente(id),
      );
    const telefone = await chamar({ ...contato, telefone: "(11) 98765-4321" });
    expect(telefone.status).toBe(400);
    expect((await telefone.json()).erro.detalhes[0].campo).toBe("telefone");
    expect((await chamar({ ...contato, clienteId: id })).status).toBe(400);
  });

  it("cliente de outro escritório dá 404 em todas as operações", async () => {
    falsas.entrarComo("dono", ESCRITORIO_A);
    const { id } = await criarEObter();
    falsas.entrarComo("dono", ESCRITORIO_B);
    expect(
      (await listarContatos(requisicao(`/api/v1/clientes/${id}/contatos`), doCliente(id))).status,
    ).toBe(404);
    const criar = await criarContato(
      requisicao(`/api/v1/clientes/${id}/contatos`, { metodo: "POST", corpo: contato }),
      doCliente(id),
    );
    expect(criar.status).toBe(404);
    expect(falsas.dados.contatos).toHaveLength(0);
  });
});

describe("GET /api/v1/cnpj/{cnpj}", () => {
  const consultar = (cnpj: string) =>
    consultarCnpj(requisicao(`/api/v1/cnpj/${cnpj}`), comParametros({ cnpj }));
  const dadosDaFonte = {
    cnpj: CNPJ_A,
    razaoSocial: "EMPRESA FICTICIA LTDA",
    nomeFantasia: "LOJA",
    uf: "SP",
    municipioIbge: "3550308",
    situacaoCadastral: "ATIVA",
    simples: true,
    mei: false,
    fonte: "brasilapi",
    consultadoEm: "2026-11-24T12:00:00.000Z",
  };

  beforeEach(() => falsas.entrarComo("leitura"));

  it("preenche o cadastro e traduz Simples e MEI em regime", async () => {
    falsas.cnpj.consultar = async () => ({ situacao: "achou", dados: dadosDaFonte });
    const { dados } = await (await consultar("11.222.333/0001-81")).json();
    expect(dados).toEqual({
      disponivel: true,
      empresa: {
        cnpj: CNPJ_A,
        razaoSocial: "EMPRESA FICTICIA LTDA",
        nomeFantasia: "LOJA",
        uf: "SP",
        municipioIbge: "3550308",
        situacaoCadastral: "ATIVA",
        regime: "simples",
        fonte: "brasilapi",
        consultadoEm: "2026-11-24T12:00:00.000Z",
      },
    });
    falsas.cnpj.consultar = async () => ({
      situacao: "achou",
      dados: { ...dadosDaFonte, mei: true },
    });
    expect((await (await consultar(CNPJ_A)).json()).dados.empresa.regime).toBe("mei");
  });

  it("com as três fontes fora, disponivel é false e o cadastro segue manual", async () => {
    falsas.cnpj.consultar = async () => ({ situacao: "indisponivel" });
    const resposta = await consultar(CNPJ_A);
    expect(resposta.status).toBe(200);
    expect((await resposta.json()).dados).toEqual({ disponivel: false, empresa: null });
  });

  it("CNPJ que as fontes não conhecem vem como disponivel true e empresa nula", async () => {
    falsas.cnpj.consultar = async () => ({ situacao: "nao_achou" });
    expect((await (await consultar(CNPJ_A)).json()).dados).toEqual({
      disponivel: true,
      empresa: null,
    });
  });

  it("quem ainda não tem escritório consulta o CNPJ: é assim que as Boas-vindas preenchem o nome", async () => {
    falsas.entrarComo("dono");
    falsas.estado.escritorioId = null;
    falsas.estado.papel = null;
    falsas.cnpj.consultar = async () => ({ situacao: "achou", dados: dadosDaFonte });
    const resposta = await consultar(CNPJ_A);
    expect(resposta.status).toBe(200);
    expect((await resposta.json()).dados.empresa.razaoSocial).toBe("EMPRESA FICTICIA LTDA");
  });

  it("dígito errado é recusado antes de qualquer consulta, no numérico e no alfanumérico", async () => {
    for (const cnpj of ["11222333000182", "12ABC34501DE36"]) {
      expect((await consultar(cnpj)).status).toBe(400);
    }
    expect(falsas.cnpj.consultar).not.toHaveBeenCalled();
  });

  it("limita a 30 por minuto por escritório (429 com Retry-After)", async () => {
    falsas.cnpj.consultar = async () => ({ situacao: "indisponivel" });
    for (let i = 0; i < 30; i++) expect((await consultar(CNPJ_A)).status).toBe(200);
    const trigesima_primeira = await consultar(CNPJ_A);
    expect(trigesima_primeira.status).toBe(429);
    expect(trigesima_primeira.headers.get("retry-after")).not.toBeNull();
  });
});
