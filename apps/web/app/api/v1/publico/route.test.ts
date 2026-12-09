import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET as callback } from "@/app/auth/callback/route";
import { usarDependencias } from "@/server/dependencias";
import {
  comParametros,
  criarFalsas,
  ORIGEM,
  requisicao,
  type Falsas,
} from "@/server/testes/falsas";
import { POST as criarConta } from "./contas/route";
import { POST as esqueci } from "./senhas/esqueci/route";
import { POST as entrar } from "./sessoes/route";

let falsas: Falsas;
beforeEach(() => {
  falsas = criarFalsas();
  usarDependencias(falsas);
});
afterEach(() => usarDependencias(null));

const nada = comParametros({});
const conta = {
  nome: "Fulana de Tal",
  email: "Nova@Exemplo.test",
  senha: "uma-senha-boa-123",
  tokenTurnstile: "turnstile-bom",
};
const publica = (caminho: string, corpo: unknown, ip = "203.0.113.1") =>
  requisicao(caminho, { metodo: "POST", corpo, cabecalhos: { "x-real-ip": ip } });

describe("POST /api/v1/publico/contas", () => {
  it("cria a conta e pede a confirmação por e-mail (201), com o e-mail em minúsculas", async () => {
    const resposta = await criarConta(publica("/api/v1/publico/contas", conta), nada);
    expect(resposta.status).toBe(201);
    expect(await resposta.json()).toEqual({ dados: { confirmarEmail: true } });
    expect(falsas.autenticacao.criarConta).toHaveBeenCalledWith(
      { nome: "Fulana de Tal", email: "nova@exemplo.test", senha: conta.senha },
      `${ORIGEM}/auth/callback?tipo=confirmacao`,
    );
  });

  it("recusa sem Turnstile válido (400) e não chega a criar a conta", async () => {
    const resposta = await criarConta(
      publica("/api/v1/publico/contas", { ...conta, tokenTurnstile: "token-falso" }),
      nada,
    );
    expect(resposta.status).toBe(400);
    expect((await resposta.json()).erro.detalhes).toEqual([
      { campo: "tokenTurnstile", codigo: "invalido" },
    ]);
    expect(falsas.autenticacao.criarConta).not.toHaveBeenCalled();
  });

  it("400 para campo desconhecido e para senha curta", async () => {
    const extra = await criarConta(
      publica("/api/v1/publico/contas", { ...conta, papel: "dono" }),
      nada,
    );
    expect(extra.status).toBe(400);
    const curta = await criarConta(
      publica("/api/v1/publico/contas", { ...conta, senha: "curta" }),
      nada,
    );
    expect(curta.status).toBe(400);
  });

  it("responde igual para e-mail novo e e-mail que já existe", async () => {
    const a = await criarConta(publica("/api/v1/publico/contas", conta, "198.51.100.1"), nada);
    const b = await criarConta(
      publica(
        "/api/v1/publico/contas",
        { ...conta, email: "ja.existe@exemplo.test" },
        "198.51.100.2",
      ),
      nada,
    );
    expect(a.status).toBe(b.status);
    expect(await a.json()).toEqual(await b.json());
  });

  it("limita a 5 por hora por IP (429 com Retry-After)", async () => {
    for (let i = 0; i < 5; i++) {
      expect((await criarConta(publica("/api/v1/publico/contas", conta), nada)).status).toBe(201);
    }
    const sexta = await criarConta(publica("/api/v1/publico/contas", conta), nada);
    expect(sexta.status).toBe(429);
    expect(Number(sexta.headers.get("retry-after"))).toBeGreaterThan(0);
    const outroIp = await criarConta(
      publica("/api/v1/publico/contas", conta, "203.0.113.99"),
      nada,
    );
    expect(outroIp.status).toBe(201);
  });

  it("senha fraca vira 400 no campo senha", async () => {
    falsas.autenticacao.criarConta = async () => "senha_fraca";
    const resposta = await criarConta(publica("/api/v1/publico/contas", conta), nada);
    expect(resposta.status).toBe(400);
    expect((await resposta.json()).erro.detalhes[0].campo).toBe("senha");
  });

  it("com o login aceitando a conta sem confirmação, a pessoa já entra (201, confirmarEmail false)", async () => {
    falsas.autenticacao.criarConta = async () => "entrou";
    const resposta = await criarConta(publica("/api/v1/publico/contas", conta), nada);
    expect(resposta.status).toBe(201);
    expect(await resposta.json()).toEqual({ dados: { confirmarEmail: false } });
  });

  it("e-mail que já tem conta vira 400 no campo e-mail", async () => {
    falsas.autenticacao.criarConta = async () => "ja_existe";
    const resposta = await criarConta(publica("/api/v1/publico/contas", conta), nada);
    expect(resposta.status).toBe(400);
    expect((await resposta.json()).erro.detalhes[0]).toMatchObject({
      campo: "email",
      codigo: "ja_existe",
    });
  });
});

describe("POST /api/v1/publico/sessoes", () => {
  const login = { email: "dono@exemplo.test", senha: "senha-certa-123" };

  it("entra e devolve o Eu (200)", async () => {
    falsas.entrarComo("dono");
    const resposta = await entrar(publica("/api/v1/publico/sessoes", login), nada);
    expect(resposta.status).toBe(200);
    const { dados } = await resposta.json();
    expect(dados.usuario.email).toBe("dono@exemplo.test");
    expect(dados.papel).toBe("dono");
    expect(dados.aceitesPendentes).toBeInstanceOf(Array);
  });

  it("senha errada e e-mail que não existe dão a mesma resposta 401", async () => {
    const a = await entrar(publica("/api/v1/publico/sessoes", { ...login, senha: "errada" }), nada);
    const b = await entrar(
      publica("/api/v1/publico/sessoes", { email: "ninguem@exemplo.test", senha: "errada" }),
      nada,
    );
    expect(a.status).toBe(401);
    const [ca, cb] = [await a.json(), await b.json()];
    expect(ca.erro.codigo).toBe("SEM_SESSAO");
    expect({ ...ca.erro, idRequisicao: 0 }).toEqual({ ...cb.erro, idRequisicao: 0 });
  });

  it("a sexta tentativa com o mesmo e-mail em 15 min é recusada, mesmo trocando de IP", async () => {
    for (let i = 0; i < 5; i++) {
      const r = await entrar(
        publica("/api/v1/publico/sessoes", { ...login, senha: "errada" }, `198.51.100.${i + 1}`),
        nada,
      );
      expect(r.status).toBe(401);
    }
    const sexta = await entrar(
      publica("/api/v1/publico/sessoes", { ...login, senha: "errada" }, "198.51.100.200"),
      nada,
    );
    expect(sexta.status).toBe(429);
    expect(sexta.headers.get("retry-after")).not.toBeNull();
  });

  it("limita a 10 por IP a cada 15 min, mesmo com e-mails diferentes", async () => {
    for (let i = 0; i < 10; i++) {
      await entrar(
        publica("/api/v1/publico/sessoes", { email: `pessoa${i}@exemplo.test`, senha: "x" }),
        nada,
      );
    }
    const decima_primeira = await entrar(
      publica("/api/v1/publico/sessoes", { email: "outra@exemplo.test", senha: "x" }),
      nada,
    );
    expect(decima_primeira.status).toBe(429);
  });
});

describe("POST /api/v1/publico/senhas/esqueci", () => {
  const pedido = { email: "alguem@exemplo.test", tokenTurnstile: "turnstile-bom" };

  it("responde 202 sempre igual, exista o e-mail ou não", async () => {
    const a = await esqueci(publica("/api/v1/publico/senhas/esqueci", pedido), nada);
    const b = await esqueci(
      publica("/api/v1/publico/senhas/esqueci", { ...pedido, email: "outro@exemplo.test" }),
      nada,
    );
    expect(a.status).toBe(202);
    expect(await a.json()).toEqual(await b.json());
    expect(falsas.autenticacao.pedirRecuperacao).toHaveBeenCalledWith(
      "alguem@exemplo.test",
      `${ORIGEM}/auth/callback?tipo=recuperacao`,
    );
  });

  it("exige Turnstile válido", async () => {
    const resposta = await esqueci(
      publica("/api/v1/publico/senhas/esqueci", { ...pedido, tokenTurnstile: "falso" }),
      nada,
    );
    expect(resposta.status).toBe(400);
    expect(falsas.autenticacao.pedirRecuperacao).not.toHaveBeenCalled();
  });

  it("limita a 5 por hora por e-mail, trocando de IP", async () => {
    for (let i = 0; i < 5; i++) {
      await esqueci(publica("/api/v1/publico/senhas/esqueci", pedido, `198.51.100.${i + 1}`), nada);
    }
    const sexta = await esqueci(
      publica("/api/v1/publico/senhas/esqueci", pedido, "198.51.100.90"),
      nada,
    );
    expect(sexta.status).toBe(429);
  });
});

describe("GET /auth/callback", () => {
  const abrir = (consulta: string) =>
    callback(
      requisicao(`/auth/callback?${consulta}`, { cabecalhos: { "x-real-ip": "203.0.113.5" } }),
      nada,
    );

  it("troca o code por sessão e manda para as boas-vindas", async () => {
    const resposta = await abrir("code=codigo-bom&tipo=confirmacao");
    expect(resposta.status).toBe(303);
    expect(resposta.headers.get("location")).toBe(`${ORIGEM}/boas-vindas`);
  });

  it("na recuperação manda redefinir a senha", async () => {
    const resposta = await abrir("code=codigo-bom&tipo=recuperacao");
    expect(resposta.headers.get("location")).toBe(`${ORIGEM}/redefinir-senha`);
  });

  it("code inválido ou ausente volta para entrar, sem erro cru", async () => {
    expect((await abrir("code=codigo-ruim&tipo=confirmacao")).headers.get("location")).toContain(
      "/entrar",
    );
    expect((await abrir("error=access_denied")).headers.get("location")).toContain("/entrar");
    expect((await abrir("code=codigo-ruim&tipo=recuperacao")).headers.get("location")).toContain(
      "/esqueci-senha",
    );
  });
});
