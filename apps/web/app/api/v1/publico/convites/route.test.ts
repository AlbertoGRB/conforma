import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as convidar } from "@/app/api/v1/convites/route";
import { usarDependencias } from "@/server/dependencias";
import {
  comParametros,
  criarFalsas,
  ESCRITORIO_A,
  requisicao,
  type Falsas,
} from "@/server/testes/falsas";
import { POST as consultar } from "./consultar/route";
import { POST as criarConta } from "./conta/route";

let falsas: Falsas;
beforeEach(() => {
  falsas = criarFalsas();
  usarDependencias(falsas);
});
afterEach(() => usarDependencias(null));

const nada = comParametros({});
const tokenDoLink = (link: string) => decodeURIComponent(new URL(link).searchParams.get("token")!);

/** O dono convida e sai: quem abre o link do e-mail é um visitante sem sessão. */
async function convidarESair(email = "nova@exemplo.test") {
  falsas.entrarComo("dono");
  await convidar(
    requisicao("/api/v1/convites", { metodo: "POST", corpo: { email, papel: "analista" } }),
    nada,
  );
  falsas.entrarComo(null);
  return tokenDoLink(falsas.emailsEnviados.at(-1)!.link);
}

const consultarToken = (token: string) =>
  consultar(
    requisicao("/api/v1/publico/convites/consultar", { metodo: "POST", corpo: { token } }),
    nada,
  );

const criarPeloLink = (corpo: Record<string, unknown>) =>
  criarConta(requisicao("/api/v1/publico/convites/conta", { metodo: "POST", corpo }), nada);

describe("POST /api/v1/publico/convites/consultar", () => {
  it("mostra a quem abriu o link o escritório, o e-mail, o papel e a validade", async () => {
    const token = await convidarESair();
    const resposta = await consultarToken(token);
    expect(resposta.status).toBe(200);
    const { dados } = await resposta.json();
    expect(dados).toEqual({
      escritorioNome: "Contábil Aurora",
      email: "nova@exemplo.test",
      papel: "analista",
      expiraEm: "2026-12-01T12:00:00.000Z",
      temConta: false,
    });
  });

  it("diz quando o e-mail já tem conta, para a tela pedir que a pessoa entre", async () => {
    const token = await convidarESair("analista@exemplo.test");
    const { dados } = await (await consultarToken(token)).json();
    expect(dados.temConta).toBe(true);
  });

  it("vencido, cancelado e token errado recebem a mesma recusa (422)", async () => {
    const token = await convidarESair();
    falsas.dados.convites[0]!.expiraEm = "2026-11-01T00:00:00.000Z";
    const vencido = await consultarToken(token);
    falsas.dados.convites[0]!.expiraEm = "2026-12-01T12:00:00.000Z";
    falsas.dados.convites[0]!.canceladoEm = "2026-11-24T11:00:00.000Z";
    const cancelado = await consultarToken(token);
    const errado = await consultarToken("token-que-nao-existe-em-lugar-nenhum");

    for (const resposta of [vencido, cancelado, errado]) expect(resposta.status).toBe(422);
    const mensagens = await Promise.all(
      [vencido, cancelado, errado].map(async (r) => (await r.json()).erro.mensagem),
    );
    expect(new Set(mensagens).size).toBe(1);
  });

  it("400 para token curto e 429 pelo limite por IP", async () => {
    expect((await consultarToken("curto")).status).toBe(400);
    falsas.contadores.set("consultar_convite:desconhecido", 60);
    expect((await consultarToken("x".repeat(30))).status).toBe(429);
  });
});

describe("POST /api/v1/publico/convites/conta", () => {
  it("cria a conta já confirmada com o e-mail do convite, entra no escritório e abre a sessão", async () => {
    const token = await convidarESair();
    const resposta = await criarPeloLink({
      token,
      nome: "Pessoa Nova",
      senha: "uma-senha-longa-1",
    });

    expect(resposta.status).toBe(201);
    const { dados } = await resposta.json();
    expect(dados.usuario.email).toBe("nova@exemplo.test");
    expect(dados.papel).toBe("analista");
    expect(dados.escritorio.id).toBe(ESCRITORIO_A);
    expect(falsas.autenticacao.criarContaConfirmada).toHaveBeenCalledWith({
      nome: "Pessoa Nova",
      email: "nova@exemplo.test",
      senha: "uma-senha-longa-1",
    });
    expect(falsas.autenticacao.entrar).toHaveBeenCalledWith(
      "nova@exemplo.test",
      "uma-senha-longa-1",
    );
    expect(falsas.dados.convites[0]!.aceitoEm).not.toBeNull();
  });

  it("o link vale uma vez só", async () => {
    const token = await convidarESair();
    const corpo = { token, nome: "Pessoa Nova", senha: "uma-senha-longa-1" };
    expect((await criarPeloLink(corpo)).status).toBe(201);
    falsas.entrarComo(null);
    expect((await criarPeloLink(corpo)).status).toBe(422);
    expect((await consultarToken(token)).status).toBe(422);
  });

  it("o e-mail vem do convite: o corpo não aceita outro", async () => {
    const token = await convidarESair();
    const resposta = await criarPeloLink({
      token,
      nome: "Pessoa Nova",
      senha: "uma-senha-longa-1",
      email: "outra@exemplo.test",
    });
    expect(resposta.status).toBe(400);
    expect(falsas.autenticacao.criarContaConfirmada).not.toHaveBeenCalled();
  });

  it("409 quando o e-mail já tem conta: a pessoa entra e aceita com a sessão", async () => {
    const token = await convidarESair("analista@exemplo.test");
    const resposta = await criarPeloLink({ token, nome: "A", senha: "uma-senha-longa-1" });
    expect(resposta.status).toBe(409);
    expect((await resposta.json()).erro.codigo).toBe("DUPLICADO");
    expect(falsas.autenticacao.criarContaConfirmada).not.toHaveBeenCalled();
    expect(falsas.dados.convites[0]!.aceitoEm).toBeNull();
  });

  it("se o aceite falhar logo depois do cadastro, a conta criada é desfeita", async () => {
    const token = await convidarESair();
    vi.spyOn(falsas.equipe, "aceitarConviteDaContaNova").mockResolvedValueOnce(null);
    const resposta = await criarPeloLink({
      token,
      nome: "Pessoa Nova",
      senha: "uma-senha-longa-1",
    });
    expect(resposta.status).toBe(422);
    expect(falsas.autenticacao.apagarConta).toHaveBeenCalledTimes(1);
    expect(falsas.autenticacao.entrar).not.toHaveBeenCalled();
  });

  it("senha curta, senha fraca, token errado e limite por IP", async () => {
    const token = await convidarESair();
    expect((await criarPeloLink({ token, nome: "N", senha: "curta" })).status).toBe(400);

    vi.mocked(falsas.autenticacao.criarContaConfirmada).mockResolvedValueOnce("senha_fraca");
    const fraca = await criarPeloLink({ token, nome: "N", senha: "1234567890" });
    expect(fraca.status).toBe(400);
    expect((await fraca.json()).erro.detalhes).toEqual([{ campo: "senha", codigo: "senha_fraca" }]);

    const errado = await criarPeloLink({
      token: "token-que-nao-existe-em-lugar-nenhum",
      nome: "N",
      senha: "uma-senha-longa-1",
    });
    expect(errado.status).toBe(422);

    falsas.contadores.set("conta_pelo_convite:desconhecido", 20);
    expect((await criarPeloLink({ token, nome: "N", senha: "uma-senha-longa-1" })).status).toBe(
      429,
    );
  });
});
