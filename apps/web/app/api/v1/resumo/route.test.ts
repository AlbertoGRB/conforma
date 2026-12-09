import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { usarDependencias } from "@/server/dependencias";
import { usarDependenciasDoResumo } from "@/server/resumo/dependencias";
import {
  criarFalsasDoResumo,
  FATOS_VAZIOS,
  type FalsasDoResumo,
} from "@/server/resumo/testes/falsas";
import {
  comParametros,
  criarFalsas,
  ESCRITORIO_A,
  requisicao,
  type Falsas,
} from "@/server/testes/falsas";
import { hashDoToken as sha256 } from "@/server/token";
import { usarDependenciasDaWhatsapp } from "@/server/whatsapp/dependencias";
import {
  criarFalsasDaWhatsapp,
  PADRAO,
  type FalsasDaWhatsapp,
} from "@/server/whatsapp/testes/falsas";
import { pedirCodigoDoResumoEntrada, telefoneE164 } from "@/shared/contratos/v1-resumo";
import { GET } from "./route";
import { GET as lerPreferencia, PUT as salvarPreferencia } from "./preferencias/route";
import { POST as pedirCodigoDoWhatsapp } from "./whatsapp/codigo/route";
import { POST as confirmarCodigoDoWhatsapp } from "./whatsapp/confirmar/route";
import { POST as descadastrar } from "../publico/resumo/descadastro/route";

let falsas: Falsas;
let resumo: FalsasDoResumo;
let whatsapp: FalsasDaWhatsapp;
beforeEach(() => {
  falsas = criarFalsas();
  resumo = criarFalsasDoResumo();
  usarDependencias(falsas);
  usarDependenciasDoResumo(resumo);
  whatsapp = criarFalsasDaWhatsapp();
  usarDependenciasDaWhatsapp(whatsapp);
});
afterEach(() => {
  usarDependencias(null);
  usarDependenciasDoResumo(null);
  usarDependenciasDaWhatsapp(null);
});

const nada = comParametros({});
const salvar = (corpo: unknown) =>
  salvarPreferencia(requisicao("/api/v1/resumo/preferencias", { metodo: "PUT", corpo }), nada);
const NUMERO = "+5531999990000";
const pedirCodigo = (corpo: unknown) =>
  pedirCodigoDoWhatsapp(
    requisicao("/api/v1/resumo/whatsapp/codigo", { metodo: "POST", corpo }),
    nada,
  );
const confirmar = (corpo: unknown) =>
  confirmarCodigoDoWhatsapp(
    requisicao("/api/v1/resumo/whatsapp/confirmar", { metodo: "POST", corpo }),
    nada,
  );
async function ligarWhatsappDoEscritorio() {
  await whatsapp.repositorio.prepararInstancia({
    escritorioId: ESCRITORIO_A,
    instancia: "conforma-aaaaaaaaaaaaaaaa",
    segredo: JSON.stringify({ token: "t", segredo: "s" }),
    confirmouEm: new Date(),
  });
  whatsapp.estado.configuracoes.set(ESCRITORIO_A, { ...PADRAO, situacao: "conectado" });
}
const gastar = (corpo: unknown) =>
  descadastrar(requisicao("/api/v1/publico/resumo/descadastro", { metodo: "POST", corpo }), nada);

describe("GET /api/v1/resumo", () => {
  it("sem novidade: vazio, sem lista e sem texto", async () => {
    falsas.entrarComo("analista");
    const resposta = await GET(requisicao("/api/v1/resumo"), nada);
    expect(resposta.status).toBe(200);
    expect((await resposta.json()).dados).toEqual({
      dia: "2026-12-03",
      papel: "analista",
      vazio: true,
      lista: [],
      texto: null,
    });
  });

  it("monta a lista na hora, com o link de cada item, e devolve o texto já escrito", async () => {
    falsas.entrarComo("analista");
    resumo.estado.fatos = {
      ...FATOS_VAZIOS,
      pendenciasNovas: { bloqueia: 0, corrigir: 2, revisar: 0 },
      notasFaltando: 3,
    };
    resumo.estado.texto = {
      texto: "Bom dia! Hoje há dois ajustes para corrigir.",
      origem: "ia",
      criadoEm: "2026-12-03T10:31:00.000Z",
    };
    const { dados } = await (await GET(requisicao("/api/v1/resumo"), nada)).json();
    expect(dados.vazio).toBe(false);
    expect(dados.lista).toEqual([
      { rotulo: "Pendências novas: 2 para corrigir", href: "/pendencias?responsavel=eu" },
      { rotulo: "Notas faltando: 3", href: "/pendencias?aba=faltando" },
    ]);
    expect(dados.texto).toEqual({
      texto: "Bom dia! Hoje há dois ajustes para corrigir.",
      origem: "ia",
      criadoEm: "2026-12-03T10:31:00.000Z",
    });
  });

  it("o dono vê o escritório inteiro: o link da pendência não filtra por responsável", async () => {
    falsas.entrarComo("dono");
    resumo.estado.fatos = {
      ...FATOS_VAZIOS,
      pendenciasNovas: { bloqueia: 1, corrigir: 0, revisar: 0 },
    };
    const { dados } = await (await GET(requisicao("/api/v1/resumo"), nada)).json();
    expect(dados.lista[0].href).toBe("/pendencias");
  });

  it("responde 401 sem sessão", async () => {
    expect((await GET(requisicao("/api/v1/resumo"), nada)).status).toBe(401);
  });
});

describe("preferências do resumo", () => {
  it("o padrão é e-mail ligado e WhatsApp desligado, e diz se o WhatsApp do escritório está conectado", async () => {
    falsas.entrarComo("leitura");
    const { dados } = await (
      await lerPreferencia(requisicao("/api/v1/resumo/preferencias"), nada)
    ).json();
    expect(dados).toEqual({
      emailLigado: true,
      whatsappTelefone: null,
      whatsappAceitoEm: null,
      whatsappDoEscritorioConectado: false,
    });
    await ligarWhatsappDoEscritorio();
    const depois = await (
      await lerPreferencia(requisicao("/api/v1/resumo/preferencias"), nada)
    ).json();
    expect(depois.dados.whatsappDoEscritorioConectado).toBe(true);
  });

  it("qualquer papel desliga o próprio e-mail", async () => {
    falsas.entrarComo("leitura");
    const resposta = await salvar({ emailLigado: false, retirarWhatsapp: false });
    expect(resposta.status).toBe(200);
    expect(resumo.estado.salvas).toEqual([{ emailLigado: false, retirarWhatsapp: false }]);
  });

  it("não aceita número nem aceite por aqui: o número só entra pelo código", async () => {
    falsas.entrarComo("analista");
    const resposta = await salvar({
      emailLigado: true,
      retirarWhatsapp: false,
      whatsapp: { telefone: NUMERO, aceite: true },
    });
    expect(resposta.status).toBe(400);
    expect(resumo.estado.salvas).toHaveLength(0);
    expect((await salvar({ emailLigado: true })).status).toBe(400);
  });

  it("retira o número confirmado", async () => {
    falsas.entrarComo("analista");
    resumo.estado.preferencia = {
      emailLigado: true,
      whatsappTelefone: NUMERO,
      whatsappAceitoEm: "2026-12-03T12:00:00.000Z",
    };
    const { dados } = await (await salvar({ emailLigado: true, retirarWhatsapp: true })).json();
    expect(dados).toMatchObject({ whatsappTelefone: null, whatsappAceitoEm: null });
  });

  it("sem sessão responde 401", async () => {
    expect((await salvar({ emailLigado: false, retirarWhatsapp: false })).status).toBe(401);
  });
});

describe("telefone do resumo no contrato", () => {
  it("aceita de 10 a 15 dígitos, como a tabela, e recusa 8 e 9", () => {
    expect(telefoneE164.safeParse("+5531999990000").success).toBe(true);
    expect(telefoneE164.safeParse("+551234567890123").success).toBe(true);
    expect(telefoneE164.safeParse("+1234567890").success).toBe(true);
    expect(telefoneE164.safeParse("+12345678").success).toBe(false);
    expect(telefoneE164.safeParse("+123456789").success).toBe(false);
    expect(telefoneE164.safeParse("+5511999990000123").success).toBe(false);
    expect(telefoneE164.safeParse("5531999990000").success).toBe(false);
  });

  it("o pedido de código recusa número de 8 dígitos no Zod", () => {
    expect(pedirCodigoDoResumoEntrada.safeParse({ telefone: "+12345678" }).success).toBe(false);
    expect(pedirCodigoDoResumoEntrada.safeParse({ telefone: NUMERO }).success).toBe(true);
  });
});

describe("POST /api/v1/resumo/whatsapp/codigo", () => {
  it("manda um código de 6 dígitos ao número, só pela fila, e guarda só o hash", async () => {
    falsas.entrarComo("analista");
    await ligarWhatsappDoEscritorio();
    const resposta = await pedirCodigo({ telefone: NUMERO });
    expect(resposta.status).toBe(202);
    expect((await resposta.json()).dados.validoAte).toBe("2026-11-24T12:10:00.000Z");

    const pedido = [...resumo.estado.pedidos.values()][0];
    expect(pedido).toMatchObject({ telefone: NUMERO, validadeMinutos: 10 });
    expect(pedido?.codigoHash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(pedido)).not.toContain(resumo.estado.proximoCodigo);
    expect(pedido?.mensagemId).toBe(whatsapp.estado.mensagens[0]?.id);

    expect(whatsapp.estado.fila).toEqual([
      {
        fila: "mensagens",
        mensagem: {
          mensagemId: whatsapp.estado.mensagens[0]?.id,
          preferencia: "whatsapp",
          telefone: NUMERO,
        },
      },
    ]);
    expect(whatsapp.estado.testes[0]?.texto).toContain(resumo.estado.proximoCodigo);
    expect(whatsapp.estado.testes[0]?.destinoMascarado).not.toContain("999990000");
    expect(JSON.stringify(whatsapp.estado.testes[0]?.destinoHash)).not.toContain("999990000");
    expect(falsas.linhasDeLog.join("\n")).not.toContain("999990000");
    expect(falsas.linhasDeLog.join("\n")).not.toContain(resumo.estado.proximoCodigo);
  });

  it("até confirmar, o número não vale: continua sem número confirmado", async () => {
    falsas.entrarComo("analista");
    await ligarWhatsappDoEscritorio();
    await pedirCodigo({ telefone: NUMERO });
    const { dados } = await (
      await lerPreferencia(requisicao("/api/v1/resumo/preferencias"), nada)
    ).json();
    expect(dados.whatsappTelefone).toBeNull();
    expect(dados.whatsappAceitoEm).toBeNull();
  });

  it("com o WhatsApp do escritório desconectado, recusa (422) e nada sai", async () => {
    falsas.entrarComo("analista");
    const resposta = await pedirCodigo({ telefone: NUMERO });
    expect(resposta.status).toBe(422);
    expect((await resposta.json()).erro.detalhes).toEqual([
      { campo: "whatsapp", codigo: "whatsapp_do_escritorio_desconectado" },
    ]);
    expect(whatsapp.estado.fila).toHaveLength(0);
    expect(resumo.estado.pedidos.size).toBe(0);
  });

  it("recusa número fora do formato e campo a mais (400)", async () => {
    falsas.entrarComo("analista");
    await ligarWhatsappDoEscritorio();
    expect((await pedirCodigo({ telefone: "+12345678" })).status).toBe(400);
    expect((await pedirCodigo({ telefone: "31999990000" })).status).toBe(400);
    expect((await pedirCodigo({ telefone: NUMERO, aceite: true })).status).toBe(400);
    expect(whatsapp.estado.fila).toHaveLength(0);
  });

  it("limita a 5 pedidos por hora por pessoa (429) e o limite é da pessoa, não do escritório", async () => {
    falsas.entrarComo("analista");
    await ligarWhatsappDoEscritorio();
    for (let i = 0; i < 5; i++) expect((await pedirCodigo({ telefone: NUMERO })).status).toBe(202);
    const sexta = await pedirCodigo({ telefone: NUMERO });
    expect(sexta.status).toBe(429);
    expect(sexta.headers.get("retry-after")).not.toBeNull();
    expect(whatsapp.estado.fila).toHaveLength(5);
    falsas.entrarComo("dono");
    expect((await pedirCodigo({ telefone: NUMERO })).status).toBe(202);
  });

  it("responde 401 sem sessão", async () => {
    expect((await pedirCodigo({ telefone: NUMERO })).status).toBe(401);
  });
});

describe("POST /api/v1/resumo/whatsapp/confirmar", () => {
  async function pedirEEsperar() {
    falsas.entrarComo("analista");
    await ligarWhatsappDoEscritorio();
    await pedirCodigo({ telefone: NUMERO });
  }

  it("com o código certo, o número fica confirmado e o canal liga", async () => {
    await pedirEEsperar();
    const resposta = await confirmar({ codigo: resumo.estado.proximoCodigo });
    expect(resposta.status).toBe(200);
    expect((await resposta.json()).dados).toEqual({
      emailLigado: true,
      whatsappTelefone: NUMERO,
      whatsappAceitoEm: "2026-12-03T13:00:00.000Z",
      whatsappDoEscritorioConectado: true,
    });
    expect(resumo.estado.pedidos.size).toBe(0);
  });

  it("código errado é recusado (422) e conta a tentativa; o número não vale", async () => {
    await pedirEEsperar();
    const resposta = await confirmar({ codigo: "000000" });
    expect(resposta.status).toBe(422);
    expect((await resposta.json()).erro.detalhes).toEqual([
      { campo: "codigo", codigo: "codigo_invalido" },
    ]);
    expect(resumo.estado.preferencia.whatsappTelefone).toBeNull();
  });

  it("depois de 5 erros nem o código certo vale", async () => {
    await pedirEEsperar();
    for (let i = 0; i < 4; i++) await confirmar({ codigo: "000000" });
    const quinta = await confirmar({ codigo: "000000" });
    expect((await quinta.json()).erro.detalhes).toEqual([
      { campo: "codigo", codigo: "tentativas_esgotadas" },
    ]);
    const certo = await confirmar({ codigo: resumo.estado.proximoCodigo });
    expect(certo.status).toBe(422);
    expect(resumo.estado.preferencia.whatsappTelefone).toBeNull();
  });

  it("código vencido e pessoa sem pedido recebem 422 com o motivo", async () => {
    await pedirEEsperar();
    resumo.estado.pedidoVencido = true;
    expect(
      (await (await confirmar({ codigo: resumo.estado.proximoCodigo })).json()).erro.detalhes,
    ).toEqual([{ campo: "codigo", codigo: "codigo_expirado" }]);
    const semPedido = await confirmar({ codigo: "123456" });
    expect(semPedido.status).toBe(422);
    expect((await semPedido.json()).erro.detalhes).toEqual([
      { campo: "codigo", codigo: "sem_pedido" },
    ]);
  });

  it("recusa código que não tem 6 dígitos e campo a mais (400)", async () => {
    await pedirEEsperar();
    for (const codigo of ["12345", "1234567", "12345a", ""]) {
      expect((await confirmar({ codigo })).status).toBe(400);
    }
    expect((await confirmar({ codigo: "123456", telefone: NUMERO })).status).toBe(400);
  });

  it("responde 401 sem sessão", async () => {
    expect((await confirmar({ codigo: "123456" })).status).toBe(401);
  });
});

describe("POST /api/v1/publico/resumo/descadastro", () => {
  const TOKEN = "t".repeat(43);

  it("gasta o token uma vez e desliga o e-mail; a segunda vez não faz nada", async () => {
    resumo.estado.tokensValidos.add(sha256(TOKEN));
    const primeira = await gastar({ token: TOKEN });
    expect(primeira.status).toBe(200);
    expect((await primeira.json()).dados).toEqual({ descadastrado: true });

    const segunda = await gastar({ token: TOKEN });
    expect(segunda.status).toBe(200);
    expect((await segunda.json()).dados).toEqual({ descadastrado: false });
    expect(resumo.estado.descadastrados).toHaveLength(1);
  });

  it("o banco recebe só o hash, nunca o token", async () => {
    resumo.estado.tokensValidos.add(sha256(TOKEN));
    await gastar({ token: TOKEN });
    expect(resumo.estado.descadastrados).toEqual([sha256(TOKEN)]);
    expect(JSON.stringify(resumo.estado.descadastrados)).not.toContain(TOKEN);
  });

  it("token desconhecido responde igual ao vencido", async () => {
    const resposta = await gastar({ token: "x".repeat(43) });
    expect(resposta.status).toBe(200);
    expect((await resposta.json()).dados).toEqual({ descadastrado: false });
  });

  it("token curto ou corpo com campo a mais é recusado", async () => {
    expect((await gastar({ token: "curto" })).status).toBe(400);
    expect((await gastar({ token: TOKEN, extra: 1 })).status).toBe(400);
  });

  it("funciona sem sessão", async () => {
    falsas.entrarComo(null);
    expect((await gastar({ token: TOKEN })).status).toBe(200);
  });
});
