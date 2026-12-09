import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST as aceitarTermos } from "@/app/api/v1/termos/aceites/route";
import { POST as criarCliente, GET as listarClientes } from "@/app/api/v1/clientes/route";
import { PATCH as atualizarCliente } from "@/app/api/v1/clientes/[id]/route";
import { POST as convidar } from "@/app/api/v1/convites/route";
import { DELETE as sair } from "@/app/api/v1/sessao/route";
import { definirRota } from "./definir-rota";
import { usarDependencias } from "./dependencias";
import { ok } from "./respostas";
import { comParametros, criarFalsas, ESCRITORIO_A, requisicao, type Falsas } from "./testes/falsas";

let falsas: Falsas;
beforeEach(() => {
  falsas = criarFalsas();
  usarDependencias(falsas);
});
afterEach(() => usarDependencias(null));

const nada = comParametros({});
const CNPJ = "11222333000181";
const novoCliente = (cnpj = CNPJ) => ({
  cnpj,
  razaoSocial: "Empresa Ficticia Ltda",
  origem: "manual",
});

async function json(r: Response) {
  return (await r.json()) as {
    erro: { codigo: string; detalhes?: { campo: string; codigo: string }[] };
  };
}

describe("exigeContaAtiva", () => {
  const ESCREVE = definirRota({ limite: "escrita" }, async () => ok({ gravou: true }));
  const ESCREVE_LIVRE = definirRota({ limite: "escrita", exigeContaAtiva: false }, async () =>
    ok({ gravou: true }),
  );
  const LE = definirRota({ limite: "leitura" }, async () => ok({ leu: true }));
  const PUBLICA = definirRota({ publica: true, webhook: true, limite: "leitura" }, async () =>
    ok({ recebeu: true }),
  );
  const SEM_ESCRITORIO = definirRota({ semEscritorio: true, limite: "escrita" }, async () =>
    ok({ gravou: true }),
  );

  it.each(["teste", "ativa", "atrasada"] as const)("conta %s escreve", async (situacao) => {
    falsas.plano.situacao = situacao;
    falsas.entrarComo("dono");
    expect((await ESCREVE(requisicao("/api/v1/x", { metodo: "POST" }), nada)).status).toBe(200);
  });

  it.each(["suspensa", "cancelada"] as const)(
    "conta %s recusa POST, PUT, PATCH e DELETE com 422 CONTA_SUSPENSA",
    async (situacao) => {
      falsas.plano.situacao = situacao;
      falsas.entrarComo("dono");
      for (const metodo of ["POST", "PUT", "PATCH", "DELETE"]) {
        const resposta = await ESCREVE(requisicao("/api/v1/x", { metodo }), nada);
        expect(resposta.status).toBe(422);
        const { erro } = await json(resposta);
        expect(erro.codigo).toBe("REGRA_DE_NEGOCIO");
        expect(erro.detalhes).toEqual([{ campo: "conta", codigo: "CONTA_SUSPENSA" }]);
      }
    },
  );

  it("conta suspensa continua lendo", async () => {
    falsas.plano.situacao = "suspensa";
    falsas.entrarComo("dono");
    expect((await LE(requisicao("/api/v1/x"), nada)).status).toBe(200);
  });

  it("exigeContaAtiva: false deixa a rota escrever com a conta suspensa", async () => {
    falsas.plano.situacao = "suspensa";
    falsas.entrarComo("dono");
    expect((await ESCREVE_LIVRE(requisicao("/api/v1/x", { metodo: "POST" }), nada)).status).toBe(
      200,
    );
  });

  it("a recusa por papel e por Origin vem antes da recusa pela conta", async () => {
    falsas.plano.situacao = "suspensa";
    const POST_DONO = definirRota({ limite: "escrita", papeis: ["dono"] }, async () => ok({}));
    falsas.entrarComo("analista");
    expect((await POST_DONO(requisicao("/api/v1/x", { metodo: "POST" }), nada)).status).toBe(403);
    falsas.entrarComo("dono");
    const deFora = requisicao("/api/v1/x", {
      metodo: "POST",
      cabecalhos: { origin: "https://site-malvado.test" },
    });
    expect((await ESCREVE(deFora, nada)).status).toBe(403);
  });

  it("rota pública e rota sem escritório não passam pela conta: quem recebe dado confere sozinho", async () => {
    falsas.plano.situacao = "suspensa";
    expect((await PUBLICA(requisicao("/api/v1/x", { metodo: "POST" }), nada)).status).toBe(200);
    falsas.entrarComo("dono");
    expect((await SEM_ESCRITORIO(requisicao("/api/v1/x", { metodo: "POST" }), nada)).status).toBe(
      200,
    );
  });

  it("nas rotas da 001: cliente e convite barram, termos e sair continuam", async () => {
    falsas.plano.situacao = "suspensa";
    falsas.entrarComo("dono");
    const cliente = await criarCliente(
      requisicao("/api/v1/clientes", { metodo: "POST", corpo: novoCliente() }),
      nada,
    );
    expect(cliente.status).toBe(422);
    const convite = await convidar(
      requisicao("/api/v1/convites", {
        metodo: "POST",
        corpo: { email: "nova@exemplo.test", papel: "analista" },
      }),
      nada,
    );
    expect(convite.status).toBe(422);
    expect((await listarClientes(requisicao("/api/v1/clientes"), nada)).status).toBe(200);

    const termos = await aceitarTermos(
      requisicao("/api/v1/termos/aceites", {
        metodo: "POST",
        corpo: { documentos: [{ documento: "termos", versao: "2026-11-24" }] },
      }),
      nada,
    );
    expect(termos.status).toBe(201);
    expect((await sair(requisicao("/api/v1/sessao", { metodo: "DELETE" }), nada)).status).toBe(204);
  });
});

describe("LIMITE_DO_PLANO", () => {
  it("cadastro manual passa do limite de CNPJs: 422 com o código do limite", async () => {
    falsas.plano.limiteCnpjs = 1;
    falsas.entrarComo("dono");
    const primeiro = await criarCliente(
      requisicao("/api/v1/clientes", { metodo: "POST", corpo: novoCliente() }),
      nada,
    );
    expect(primeiro.status).toBe(201);
    const segundo = await criarCliente(
      requisicao("/api/v1/clientes", { metodo: "POST", corpo: novoCliente("11444777000161") }),
      nada,
    );
    expect(segundo.status).toBe(422);
    const { erro } = await json(segundo);
    expect(erro.codigo).toBe("REGRA_DE_NEGOCIO");
    expect(erro.detalhes).toEqual([{ campo: "cnpjs", codigo: "LIMITE_DO_PLANO" }]);
    expect(falsas.dados.clientes).toHaveLength(1);
  });

  it("cliente pausado ou arquivado não ocupa vaga", async () => {
    falsas.plano.limiteCnpjs = 1;
    falsas.entrarComo("dono");
    const criado = await criarCliente(
      requisicao("/api/v1/clientes", { metodo: "POST", corpo: novoCliente() }),
      nada,
    );
    const { id } = (await criado.json()).dados as { id: string };
    await atualizarCliente(
      requisicao(`/api/v1/clientes/${id}`, { metodo: "PATCH", corpo: { situacao: "pausado" } }),
      comParametros({ id }),
    );
    const outro = await criarCliente(
      requisicao("/api/v1/clientes", { metodo: "POST", corpo: novoCliente("11444777000161") }),
      nada,
    );
    expect(outro.status).toBe(201);
  });

  it("reativar cliente pausado também respeita o limite", async () => {
    falsas.plano.limiteCnpjs = 1;
    falsas.entrarComo("dono");
    const ativo = await criarCliente(
      requisicao("/api/v1/clientes", { metodo: "POST", corpo: novoCliente() }),
      nada,
    );
    expect(ativo.status).toBe(201);
    falsas.dados.clientes.push({
      ...falsas.dados.clientes[0]!,
      id: "00000000-0000-4000-8000-0000000000aa",
      cnpj: "11444777000161",
      situacao: "pausado",
    });
    const reativar = await atualizarCliente(
      requisicao("/api/v1/clientes/00000000-0000-4000-8000-0000000000aa", {
        metodo: "PATCH",
        corpo: { situacao: "ativo" },
      }),
      comParametros({ id: "00000000-0000-4000-8000-0000000000aa" }),
    );
    expect(reativar.status).toBe(422);
    expect((await json(reativar)).erro.detalhes).toEqual([
      { campo: "cnpjs", codigo: "LIMITE_DO_PLANO" },
    ]);
    // editar outro campo de quem já está ativo não pede vaga nova
    const editar = await atualizarCliente(
      requisicao(`/api/v1/clientes/${falsas.dados.clientes[0]!.id}`, {
        metodo: "PATCH",
        corpo: { razaoSocial: "Nome Novo Ltda", situacao: "ativo" },
      }),
      comParametros({ id: falsas.dados.clientes[0]!.id }),
    );
    expect(editar.status).toBe(200);
  });

  it("convite passa do limite de pessoas: 422, e o convite não é criado nem enviado", async () => {
    falsas.plano.limitePessoas = 1;
    falsas.entrarComo("dono", ESCRITORIO_A);
    const resposta = await convidar(
      requisicao("/api/v1/convites", {
        metodo: "POST",
        corpo: { email: "nova@exemplo.test", papel: "analista" },
      }),
      nada,
    );
    expect(resposta.status).toBe(422);
    expect((await json(resposta)).erro.detalhes).toEqual([
      { campo: "pessoas", codigo: "LIMITE_DO_PLANO" },
    ]);
    expect(falsas.dados.convites).toHaveLength(0);
    expect(falsas.emailsEnviados).toHaveLength(0);
  });

  it("convite aberto ocupa a vaga de pessoa", async () => {
    falsas.plano.limitePessoas = 2;
    falsas.entrarComo("dono");
    const convite = (email: string) =>
      convidar(
        requisicao("/api/v1/convites", { metodo: "POST", corpo: { email, papel: "analista" } }),
        nada,
      );
    expect((await convite("um@exemplo.test")).status).toBe(201);
    expect((await convite("dois@exemplo.test")).status).toBe(422);
  });
});
