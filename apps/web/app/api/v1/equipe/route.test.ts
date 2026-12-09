import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST as aceitar } from "@/app/api/v1/convites/aceitar/route";
import { POST as convidar } from "@/app/api/v1/convites/route";
import { DELETE as cancelar } from "@/app/api/v1/convites/[id]/route";
import { POST as reenviar } from "@/app/api/v1/convites/[id]/reenviar/route";
import { usarDependencias } from "@/server/dependencias";
import { hashDoToken } from "@/server/token";
import {
  comParametros,
  criarFalsas,
  ESCRITORIO_A,
  ESCRITORIO_B,
  requisicao,
  USUARIO_ANALISTA,
  USUARIO_DONO,
  type Falsas,
} from "@/server/testes/falsas";
import { GET } from "./route";
import { DELETE, PATCH } from "./[usuarioId]/route";

let falsas: Falsas;
beforeEach(() => {
  falsas = criarFalsas();
  usarDependencias(falsas);
});
afterEach(() => usarDependencias(null));

const nada = comParametros({});
const papelDe = (usuarioId: string) => comParametros({ usuarioId });
const tokenDoLink = (link: string) => decodeURIComponent(new URL(link).searchParams.get("token")!);

async function convidarAnalista(email = "analista@exemplo.test") {
  falsas.entrarComo("dono");
  const resposta = await convidar(
    requisicao("/api/v1/convites", { metodo: "POST", corpo: { email, papel: "analista" } }),
    nada,
  );
  return { resposta, convite: falsas.dados.convites.at(-1) };
}

describe("GET /api/v1/equipe", () => {
  it("lista membros com e-mail e convites com situação, para qualquer papel", async () => {
    falsas.entrarComo("dono");
    falsas.entrarComo("leitura");
    await convidarAnalista("novo@exemplo.test");
    falsas.entrarComo("leitura");
    const resposta = await GET(requisicao("/api/v1/equipe"), nada);
    expect(resposta.status).toBe(200);
    const { dados } = await resposta.json();
    expect(dados.membros.map((m: { email: string }) => m.email).sort()).toEqual([
      "dono@exemplo.test",
      "leitura@exemplo.test",
    ]);
    expect(dados.convites).toEqual([
      expect.objectContaining({
        email: "novo@exemplo.test",
        papel: "analista",
        situacao: "pendente",
      }),
    ]);
    expect(JSON.stringify(dados)).not.toContain("tokenHash");
  });

  it("não mostra a equipe de outro escritório", async () => {
    falsas.entrarComo("dono", ESCRITORIO_B);
    falsas.dados.membros.push({
      escritorioId: ESCRITORIO_A,
      usuarioId: USUARIO_ANALISTA,
      nome: "De Outro Escritório",
      papel: "analista",
      desde: "2026-11-24T10:00:00.000Z",
    });
    const { dados } = await (await GET(requisicao("/api/v1/equipe"), nada)).json();
    expect(dados.membros).toHaveLength(1);
    expect(dados.membros[0].usuarioId).toBe(USUARIO_DONO);
  });
});

describe("PATCH e DELETE /api/v1/equipe/{usuarioId}", () => {
  beforeEach(() => {
    falsas.entrarComo("analista");
    falsas.entrarComo("dono");
  });

  it("o dono muda o papel de alguém", async () => {
    const resposta = await PATCH(
      requisicao(`/api/v1/equipe/${USUARIO_ANALISTA}`, {
        metodo: "PATCH",
        corpo: { papel: "leitura" },
      }),
      papelDe(USUARIO_ANALISTA),
    );
    expect(resposta.status).toBe(200);
    expect((await resposta.json()).dados).toMatchObject({
      papel: "leitura",
      email: "analista@exemplo.test",
    });
  });

  it("analista e leitura levam 403", async () => {
    for (const papel of ["analista", "leitura"] as const) {
      falsas.entrarComo(papel);
      const resposta = await PATCH(
        requisicao(`/api/v1/equipe/${USUARIO_DONO}`, {
          metodo: "PATCH",
          corpo: { papel: "leitura" },
        }),
        papelDe(USUARIO_DONO),
      );
      expect(resposta.status).toBe(403);
      const remocao = await DELETE(
        requisicao(`/api/v1/equipe/${USUARIO_DONO}`, { metodo: "DELETE" }),
        papelDe(USUARIO_DONO),
      );
      expect(remocao.status).toBe(403);
    }
  });

  it("o último dono não é rebaixado nem removido (422)", async () => {
    const rebaixar = await PATCH(
      requisicao(`/api/v1/equipe/${USUARIO_DONO}`, {
        metodo: "PATCH",
        corpo: { papel: "analista" },
      }),
      papelDe(USUARIO_DONO),
    );
    expect(rebaixar.status).toBe(422);
    const remover = await DELETE(
      requisicao(`/api/v1/equipe/${USUARIO_DONO}`, { metodo: "DELETE" }),
      papelDe(USUARIO_DONO),
    );
    expect(remover.status).toBe(422);
    expect(falsas.dados.membros.find((m) => m.usuarioId === USUARIO_DONO)?.papel).toBe("dono");
  });

  it("com dois donos um deles pode sair", async () => {
    await PATCH(
      requisicao(`/api/v1/equipe/${USUARIO_ANALISTA}`, {
        metodo: "PATCH",
        corpo: { papel: "dono" },
      }),
      papelDe(USUARIO_ANALISTA),
    );
    const remover = await DELETE(
      requisicao(`/api/v1/equipe/${USUARIO_DONO}`, { metodo: "DELETE" }),
      papelDe(USUARIO_DONO),
    );
    expect(remover.status).toBe(204);
  });

  it("remove um analista (204) e 404 para quem não é da equipe", async () => {
    const ok = await DELETE(
      requisicao(`/api/v1/equipe/${USUARIO_ANALISTA}`, { metodo: "DELETE" }),
      papelDe(USUARIO_ANALISTA),
    );
    expect(ok.status).toBe(204);
    const fantasma = await DELETE(
      requisicao(`/api/v1/equipe/${USUARIO_ANALISTA}`, { metodo: "DELETE" }),
      papelDe(USUARIO_ANALISTA),
    );
    expect(fantasma.status).toBe(404);
  });

  it("400 para papel inventado, campo extra e id que não é UUID", async () => {
    const papel = await PATCH(
      requisicao(`/api/v1/equipe/${USUARIO_ANALISTA}`, {
        metodo: "PATCH",
        corpo: { papel: "chefe" },
      }),
      papelDe(USUARIO_ANALISTA),
    );
    expect(papel.status).toBe(400);
    const extra = await PATCH(
      requisicao(`/api/v1/equipe/${USUARIO_ANALISTA}`, {
        metodo: "PATCH",
        corpo: { papel: "leitura", x: 1 },
      }),
      papelDe(USUARIO_ANALISTA),
    );
    expect(extra.status).toBe(400);
    const id = await DELETE(requisicao("/api/v1/equipe/abc", { metodo: "DELETE" }), papelDe("abc"));
    expect(id.status).toBe(400);
  });
});

describe("POST /api/v1/convites", () => {
  it("cria o convite (201), manda o e-mail e guarda só o hash do token", async () => {
    const { resposta, convite } = await convidarAnalista("Pessoa.Nova@Exemplo.test");
    expect(resposta.status).toBe(201);
    const { dados } = await resposta.json();
    expect(dados).toMatchObject({
      email: "pessoa.nova@exemplo.test",
      papel: "analista",
      situacao: "pendente",
    });
    expect(dados.expiraEm).toBe("2026-12-01T12:00:00.000Z");

    expect(falsas.emailsEnviados).toHaveLength(1);
    const enviado = falsas.emailsEnviados[0]!;
    expect(enviado.para).toBe("pessoa.nova@exemplo.test");
    expect(enviado.escritorioNome).toBe("Contábil Aurora");
    const token = tokenDoLink(enviado.link);
    expect(token.length).toBeGreaterThanOrEqual(20);
    expect(convite?.tokenHash).toBe(hashDoToken(token));
    expect(convite?.tokenHash).not.toBe(token);
    expect(JSON.stringify(falsas.dados.convites)).not.toContain(token);
  });

  it("analista e leitura levam 403 e nada é enviado", async () => {
    for (const papel of ["analista", "leitura"] as const) {
      falsas.entrarComo(papel);
      const resposta = await convidar(
        requisicao("/api/v1/convites", {
          metodo: "POST",
          corpo: { email: "x@exemplo.test", papel: "leitura" },
        }),
        nada,
      );
      expect(resposta.status).toBe(403);
    }
    expect(falsas.emailsEnviados).toHaveLength(0);
  });

  it("409 para quem já está na equipe e para convite aberto repetido", async () => {
    falsas.entrarComo("analista");
    const membro = await convidarAnalista("analista@exemplo.test");
    expect(membro.resposta.status).toBe(409);
    expect((await convidarAnalista("novo@exemplo.test")).resposta.status).toBe(201);
    expect((await convidarAnalista("novo@exemplo.test")).resposta.status).toBe(409);
  });

  it("400 para e-mail inválido e papel inventado", async () => {
    falsas.entrarComo("dono");
    const email = await convidar(
      requisicao("/api/v1/convites", {
        metodo: "POST",
        corpo: { email: "sem-arroba", papel: "leitura" },
      }),
      nada,
    );
    expect(email.status).toBe(400);
    const papel = await convidar(
      requisicao("/api/v1/convites", {
        metodo: "POST",
        corpo: { email: "a@exemplo.test", papel: "chefe" },
      }),
      nada,
    );
    expect(papel.status).toBe(400);
  });

  it("limite de 50 convites por dia por escritório (429)", async () => {
    falsas.entrarComo("dono");
    falsas.contadores.set(`convite:${ESCRITORIO_A}`, 50);
    const resposta = await convidar(
      requisicao("/api/v1/convites", {
        metodo: "POST",
        corpo: { email: "a@exemplo.test", papel: "leitura" },
      }),
      nada,
    );
    expect(resposta.status).toBe(429);
    expect(resposta.headers.get("retry-after")).not.toBeNull();
  });
});

describe("link do convite para copiar (ambiente de teste)", () => {
  it("sem o modo de link, a resposta não traz o link", async () => {
    const { resposta } = await convidarAnalista();
    const { dados } = await resposta.json();
    expect(dados).toMatchObject({ link: null, emailEnviado: true });
  });

  it("com o modo de link, o dono recebe o mesmo link do e-mail", async () => {
    falsas.conviteComLink = () => true;
    const { resposta, convite } = await convidarAnalista();
    expect(resposta.status).toBe(201);
    const { dados } = await resposta.json();
    expect(dados.emailEnviado).toBe(true);
    expect(dados.link).toBe(falsas.emailsEnviados[0]!.link);
    expect(convite?.tokenHash).toBe(hashDoToken(tokenDoLink(dados.link)));
  });

  it("com o modo de link, e-mail recusado não perde o convite: o link vem para copiar", async () => {
    falsas.conviteComLink = () => true;
    falsas.email.enviarConvite = async () => {
      throw new Error("o provedor recusou o destinatário");
    };
    const { resposta, convite } = await convidarAnalista();
    expect(resposta.status).toBe(201);
    const { dados } = await resposta.json();
    expect(dados.emailEnviado).toBe(false);
    expect(convite?.tokenHash).toBe(hashDoToken(tokenDoLink(dados.link)));
    const log = falsas.linhasDeLog.join(" ");
    expect(log).toContain('"evento":"convite_sem_email"');
    expect(log).not.toContain(tokenDoLink(dados.link));
  });

  it("sem o modo de link, e-mail recusado continua sendo erro", async () => {
    falsas.email.enviarConvite = async () => {
      throw new Error("o provedor recusou o destinatário");
    };
    const { resposta } = await convidarAnalista();
    expect(resposta.status).toBe(500);
  });

  it("reenviar no modo de link devolve um link novo, que troca o antigo", async () => {
    falsas.conviteComLink = () => true;
    const primeiro = await (await convidarAnalista()).resposta.json();
    const resposta = await reenviar(
      requisicao(`/api/v1/convites/${primeiro.dados.id}/reenviar`, { metodo: "POST" }),
      comParametros({ id: primeiro.dados.id }),
    );
    expect(resposta.status).toBe(202);
    const { dados } = await resposta.json();
    expect(dados.link).not.toBe(primeiro.dados.link);
    expect(falsas.dados.convites.at(-1)?.tokenHash).toBe(hashDoToken(tokenDoLink(dados.link)));
  });
});

describe("reenviar e cancelar convite", () => {
  it("reenviar gera token novo, renova a validade e responde 202", async () => {
    const { convite } = await convidarAnalista();
    const tokenAntigo = tokenDoLink(falsas.emailsEnviados[0]!.link);
    const resposta = await reenviar(
      requisicao(`/api/v1/convites/${convite!.id}/reenviar`, { metodo: "POST" }),
      comParametros({ id: convite!.id }),
    );
    expect(resposta.status).toBe(202);
    expect(falsas.emailsEnviados).toHaveLength(2);
    const tokenNovo = tokenDoLink(falsas.emailsEnviados[1]!.link);
    expect(tokenNovo).not.toBe(tokenAntigo);
    expect(falsas.dados.convites[0]!.tokenHash).toBe(hashDoToken(tokenNovo));
  });

  it("cancelar responde 204 e o convite cancelado não reenvia nem aceita (422)", async () => {
    const { convite } = await convidarAnalista();
    const parametros = comParametros({ id: convite!.id });
    const resposta = await cancelar(
      requisicao(`/api/v1/convites/${convite!.id}`, { metodo: "DELETE" }),
      parametros,
    );
    expect(resposta.status).toBe(204);
    const de_novo = await reenviar(
      requisicao(`/api/v1/convites/${convite!.id}/reenviar`, { metodo: "POST" }),
      parametros,
    );
    expect(de_novo.status).toBe(422);
  });

  it("dono de outro escritório recebe 404 e analista 403", async () => {
    const { convite } = await convidarAnalista();
    const parametros = comParametros({ id: convite!.id });
    falsas.entrarComo("dono", ESCRITORIO_B);
    const alheio = await cancelar(
      requisicao(`/api/v1/convites/${convite!.id}`, { metodo: "DELETE" }),
      parametros,
    );
    expect(alheio.status).toBe(404);
    falsas.entrarComo("analista");
    const analista = await cancelar(
      requisicao(`/api/v1/convites/${convite!.id}`, { metodo: "DELETE" }),
      parametros,
    );
    expect(analista.status).toBe(403);
  });
});

describe("POST /api/v1/convites/aceitar", () => {
  const aceitarToken = (token: string) =>
    aceitar(requisicao("/api/v1/convites/aceitar", { metodo: "POST", corpo: { token } }), nada);

  async function conviteEToken() {
    await convidarAnalista();
    const token = tokenDoLink(falsas.emailsEnviados[0]!.link);
    // quem aceita é outra conta, ainda sem escritório
    falsas.estado.usuario = {
      id: USUARIO_ANALISTA,
      email: "analista@exemplo.test",
      nome: "Analista Teste",
    };
    falsas.estado.escritorioId = null;
    falsas.estado.papel = null;
    return token;
  }

  it("a conta com o mesmo e-mail entra só nesse escritório, com o papel do convite", async () => {
    const token = await conviteEToken();
    const resposta = await aceitarToken(token);
    expect(resposta.status).toBe(200);
    const { dados } = await resposta.json();
    expect(dados.papel).toBe("analista");
    expect(dados.escritorio.id).toBe(ESCRITORIO_A);
  });

  it("outro e-mail, convite vencido e token errado recebem a mesma recusa (422)", async () => {
    const token = await conviteEToken();
    falsas.estado.usuario = { id: "estranho", email: "estranho@exemplo.test", nome: "Estranho" };
    const outroEmail = await aceitarToken(token);

    falsas.estado.usuario = { id: USUARIO_ANALISTA, email: "analista@exemplo.test", nome: "A" };
    falsas.dados.convites[0]!.expiraEm = "2026-11-01T00:00:00.000Z";
    const vencido = await aceitarToken(token);
    const errado = await aceitarToken("token-que-nao-existe-em-lugar-nenhum");

    for (const resposta of [outroEmail, vencido, errado]) expect(resposta.status).toBe(422);
    const mensagens = await Promise.all(
      [outroEmail, vencido, errado].map(async (r) => (await r.json()).erro.mensagem),
    );
    expect(new Set(mensagens).size).toBe(1);
  });

  it("convite já aceito não vale de novo", async () => {
    const token = await conviteEToken();
    expect((await aceitarToken(token)).status).toBe(200);
    expect((await aceitarToken(token)).status).toBe(422);
  });

  it("400 para token curto demais, 401 sem sessão e 429 pelo limite por IP", async () => {
    falsas.estado.usuario = { id: "u", email: "u@exemplo.test", nome: "U" };
    expect((await aceitarToken("curto")).status).toBe(400);
    falsas.estado.usuario = null;
    expect((await aceitarToken("x".repeat(30))).status).toBe(401);

    falsas.estado.usuario = { id: "u", email: "u@exemplo.test", nome: "U" };
    falsas.contadores.set("aceitar_convite:desconhecido", 20);
    expect((await aceitarToken("x".repeat(30))).status).toBe(429);
  });
});
