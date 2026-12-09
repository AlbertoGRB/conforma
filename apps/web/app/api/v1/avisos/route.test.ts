import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { usarDependencias } from "@/server/dependencias";
import { usarDependenciasDaIa } from "@/server/ia/dependencias";
import { criarFalsasDaIa, type FalsasDaIa } from "@/server/ia/testes/falsas";
import { usarDependenciasDoAviso } from "@/server/aviso/dependencias";
import { RecusaDoAviso } from "@/server/aviso/portas";
import {
  avisoDoBanco,
  AVISO,
  CAUSA,
  CAUSA_2,
  CLIENTE,
  CONTATO,
  criarFalsasDoAviso,
  type FalsasDoAviso,
} from "@/server/aviso/testes/falsas";
import { comParametros, criarFalsas, requisicao, type Falsas } from "@/server/testes/falsas";
import { GET as dados } from "../notas/[id]/dados/route";
import { POST as cpf } from "../notas/[id]/cpf-exibido/route";
import { GET as listar, POST as enviar } from "./route";
import { GET as detalhe } from "./[id]/route";
import { POST as rascunhar } from "./rascunho/route";

let falsas: Falsas;
let ia: FalsasDaIa;
let aviso: FalsasDoAviso;
beforeEach(() => {
  falsas = criarFalsas();
  ia = criarFalsasDaIa();
  aviso = criarFalsasDoAviso();
  usarDependencias(falsas);
  usarDependenciasDaIa(ia);
  usarDependenciasDoAviso(aviso);
});
afterEach(() => {
  usarDependencias(null);
  usarDependenciasDaIa(null);
  usarDependenciasDoAviso(null);
});

const nada = comParametros({});
const ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const CHAVE = "99999999-9999-4999-8999-999999999999";
const pedido = (extra: Record<string, unknown> = {}) => ({
  clienteId: CLIENTE,
  contatoId: CONTATO,
  canal: "whatsapp",
  itens: [{ causaId: CAUSA }],
  ...extra,
});
const envio = (extra: Record<string, unknown> = {}) =>
  pedido({
    assunto: "Conferência",
    texto: "Olá, Ponte Alta. Há um ajuste nas notas NF-e 18.204 e NF-e 18.211.",
    origemDoTexto: "ia",
    editado: false,
    ...extra,
  });
const postar = (
  corpo: unknown,
  cabecalhos: Record<string, string> = { "idempotency-key": CHAVE },
) => enviar(requisicao("/api/v1/avisos", { metodo: "POST", corpo, cabecalhos }), nada);
const rascunho = (corpo: unknown) =>
  rascunhar(requisicao("/api/v1/avisos/rascunho", { metodo: "POST", corpo }), nada);
const codigoDaRegra = async (resposta: Response) =>
  (await resposta.json()).erro.detalhes?.[0]?.codigo;

describe("papéis", () => {
  it("leitura não avisa, não rascunha, não vê o histórico e não pede CPF", async () => {
    falsas.entrarComo("leitura");
    expect((await rascunho(pedido())).status).toBe(403);
    expect((await postar(envio())).status).toBe(403);
    expect((await listar(requisicao("/api/v1/avisos"), nada)).status).toBe(403);
    expect(
      (await detalhe(requisicao(`/api/v1/avisos/${ID}`), comParametros({ id: ID }))).status,
    ).toBe(403);
    const pedirCpf = await cpf(
      requisicao(`/api/v1/notas/${ID}/cpf-exibido`, { metodo: "POST", corpo: {} }),
      comParametros({ id: ID }),
    );
    expect(pedirCpf.status).toBe(403);
    expect(aviso.estado.cpfRegistrado).toBe(false);
    expect(aviso.estado.criados).toHaveLength(0);
  });

  it("leitura vê os dados da nota; sem sessão é 401", async () => {
    aviso.estado.dadosDaNota = { notaId: ID } as never;
    falsas.entrarComo("leitura");
    const r = await dados(requisicao(`/api/v1/notas/${ID}/dados`), comParametros({ id: ID }));
    expect(r.status).toBe(200);
    falsas.entrarComo(null);
    expect(
      (await dados(requisicao(`/api/v1/notas/${ID}/dados`), comParametros({ id: ID }))).status,
    ).toBe(401);
  });

  it("dados de nota que não é visível é 404", async () => {
    falsas.entrarComo("dono");
    const r = await dados(requisicao(`/api/v1/notas/${ID}/dados`), comParametros({ id: ID }));
    expect(r.status).toBe(404);
  });

  it("analista pede o CPF e recebe 204, mesmo com a conta suspensa", async () => {
    falsas.entrarComo("analista");
    falsas.plano.situacao = "suspensa";
    const r = await cpf(
      requisicao(`/api/v1/notas/${ID}/cpf-exibido`, { metodo: "POST", corpo: {} }),
      comParametros({ id: ID }),
    );
    expect(r.status).toBe(204);
    expect(aviso.estado.cpfRegistrado).toBe(true);
  });
});

describe("validação estrita", () => {
  beforeEach(() => falsas.entrarComo("dono"));

  it("campo a mais, seis itens e causa repetida são 400", async () => {
    expect((await rascunho(pedido({ extra: 1 }))).status).toBe(400);
    const seis = Array.from({ length: 6 }, (_, i) => ({
      causaId: `eeeeeeee-eeee-4eee-8eee-00000000010${i}`,
    }));
    expect((await rascunho(pedido({ itens: seis }))).status).toBe(400);
    expect(
      (await rascunho(pedido({ itens: [{ causaId: CAUSA }, { causaId: CAUSA }] }))).status,
    ).toBe(400);
  });

  it("o envio exige Idempotency-Key", async () => {
    expect((await postar(envio(), {})).status).toBe(400);
    expect(aviso.estado.criados).toHaveLength(0);
  });
});

describe("recusas de regra: nada é gravado", () => {
  beforeEach(() => falsas.entrarComo("dono"));

  it("cliente pausado", async () => {
    aviso.estado.contexto!.cliente.situacao = "pausado";
    for (const r of [await rascunho(pedido()), await postar(envio())]) {
      expect(r.status).toBe(422);
      expect(await codigoDaRegra(r)).toBe("CLIENTE_INATIVO");
    }
  });

  it("contato que não recebe avisos", async () => {
    aviso.estado.contexto!.contato.recebeAvisos = false;
    expect(await codigoDaRegra(await rascunho(pedido()))).toBe("CONTATO_NAO_RECEBE_AVISOS");
    expect(await codigoDaRegra(await postar(envio()))).toBe("CONTATO_NAO_RECEBE_AVISOS");
  });

  it("contato sem canal possível", async () => {
    Object.assign(aviso.estado.contexto!.contato, { temEmail: false, temTelefone: false });
    expect(await codigoDaRegra(await rascunho(pedido()))).toBe("CONTATO_SEM_CANAL");
    aviso.estado.contexto!.contato.temTelefone = true;
    aviso.estado.contexto!.whatsapp.conectado = false;
    expect(await codigoDaRegra(await postar(envio()))).toBe("CONTATO_SEM_CANAL");
  });

  it("causa sem pendência aberta", async () => {
    aviso.estado.contexto!.itens[0]!.pendenciasAbertas = 0;
    expect(await codigoDaRegra(await rascunho(pedido()))).toBe("NADA_PARA_AVISAR");
    expect(await codigoDaRegra(await postar(envio()))).toBe("NADA_PARA_AVISAR");
  });

  it("a recusa do banco vira a mesma resposta", async () => {
    aviso.estado.recusarNaCriacao = new RecusaDoAviso("CONTATO_SEM_CANAL");
    const r = await postar(envio());
    expect(r.status).toBe(422);
    expect(await codigoDaRegra(r)).toBe("CONTATO_SEM_CANAL");
  });

  it("conta suspensa", async () => {
    falsas.plano.situacao = "suspensa";
    for (const r of [await rascunho(pedido()), await postar(envio())]) {
      expect(r.status).toBe(422);
      expect(await codigoDaRegra(r)).toBe("CONTA_SUSPENSA");
    }
    expect(aviso.estado.criados).toHaveLength(0);
  });

  it("cliente, contato ou causa de outro escritório é 404", async () => {
    aviso.estado.contexto = null;
    expect((await rascunho(pedido())).status).toBe(404);
    expect((await postar(envio())).status).toBe(404);
  });

  it("texto com CPF, CNPJ ou chave é recusado e nada é gravado", async () => {
    for (const texto of [
      "Veja o CPF 529.982.247-25",
      "CNPJ 11.222.333/0001-81",
      "Chave 35270211222333000181550010000182041000182047",
    ]) {
      const r = await postar(envio({ texto }));
      expect(r.status).toBe(422);
      expect(await codigoDaRegra(r)).toBe("TEXTO_COM_DADO_PESSOAL");
    }
    expect(aviso.estado.criados).toHaveLength(0);
  });
});

describe("rascunho", () => {
  beforeEach(() => falsas.entrarComo("analista"));

  it("com a IA ligada vem da IA, com os valores e o rodapé", async () => {
    ia.responder("Olá, {cliente}! Nas notas {notas_1} há um ajuste. Um abraço, {escritorio}.");
    const r = await rascunho(pedido());
    expect(r.status).toBe(200);
    const { dados: d } = await r.json();
    expect(d.origem).toBe("ia");
    expect(d.texto).toContain("Olá, Ponte Alta!");
    expect(d.texto).toContain("NF-e 18.204 e NF-e 18.211");
    expect(d.texto).toContain("atendimento@aurora.test");
    expect(d.canal).toBe("whatsapp");
    expect(d.assunto).toBe("Conferência das suas notas fiscais · Contábil Aurora");
    expect(d.itens[0]).toMatchObject({ causaId: CAUSA, notasTotal: 2 });
    expect(JSON.stringify(d.pedidoParaIA)).not.toContain("Ponte Alta");
  });

  it("IA desligada, sem chave ou texto recusado cai na reserva, com os valores e as notas", async () => {
    ia.estado.config = { ligada: false, tom: "formal" };
    const desligada = (await (await rascunho(pedido())).json()).dados;
    expect(desligada).toMatchObject({ origem: "reserva", motivo: "desligada" });
    expect(desligada.texto).toContain("NF-e 18.204 e NF-e 18.211");
    expect(desligada.texto).toContain("Ponte Alta");

    ia.estado.config = { ligada: true, tom: "formal" };
    ia.responder("Nas notas {notas_1} o valor é 100 reais. {cliente} {escritorio}");
    const recusada = (await (await rascunho(pedido())).json()).dados;
    expect(recusada.origem).toBe("reserva");
    expect(recusada.motivo).toMatch(/^saida_recusada/);
  });

  it("acima do teto do mês cai na reserva", async () => {
    ia.estado.textosReservados = 2000;
    const r = (await (await rascunho(pedido())).json()).dados;
    expect(r).toMatchObject({ origem: "reserva", motivo: "teto_mensal" });
  });

  it("o corpo que iria à IA não tem nome, e-mail, telefone, CPF nem CNPJ", async () => {
    ia.responder("Nas notas {notas_1}, {cliente}. {escritorio}");
    aviso.estado.contexto!.itens[0]!.descricao =
      "Parafuso 7891234567895 para o contato (11) 98765-4321 x@y.test";
    await rascunho(pedido());
    const corpo = JSON.stringify(ia.estado.pedidosParaIa);
    for (const proibido of [
      "Ponte Alta",
      "Marina",
      "Contábil Aurora",
      "@",
      "98765",
      "7891234567895",
      "11222333",
    ]) {
      expect(corpo).not.toContain(proibido);
    }
    expect(corpo).toContain("Parafuso");
    expect(ia.estado.pedidosParaIa[0]!.tipo).toBe("aviso_cliente");
  });

  it("NFS-e vai sem descrição", async () => {
    ia.responder("Nas notas {notas_1}, {cliente}. {escritorio}");
    const item = aviso.estado.contexto!.itens[0]!;
    item.descricao = null;
    item.notas = [{ id: item.notas[0]!.id, modelo: "nfse", numero: "77" }];
    const d = (await (await rascunho(pedido())).json()).dados;
    expect(d.pedidoParaIA.fatos[0].descricaoProduto).toBeNull();
    expect(d.itens[0].notas).toEqual(["NFS-e 77"]);
  });

  it("até cinco causas entram, cada uma com as suas notas", async () => {
    aviso.estado.contexto!.itens.push({
      ...aviso.estado.contexto!.itens[0]!,
      causaId: CAUSA_2,
      codigo: "total_nao_fecha",
    });
    ia.responder("Notas {notas_1} e {notas_2}, {cliente}. {escritorio}");
    const d = (
      await (await rascunho(pedido({ itens: [{ causaId: CAUSA }, { causaId: CAUSA_2 }] }))).json()
    ).dados;
    expect(d.itens).toHaveLength(2);
    expect(d.pedidoParaIA.obrigatorios).toEqual([
      "{cliente}",
      "{escritorio}",
      "{notas_1}",
      "{notas_2}",
    ]);
  });

  it("devolve quantas pendências já foram avisadas hoje", async () => {
    aviso.estado.avisadas = 3;
    const d = (await (await rascunho(pedido())).json()).dados;
    expect(d.avisadasRecentemente).toBe(3);
  });

  it("limite por pessoa: a 21a chamada no minuto é 429", async () => {
    let ultimo = 200;
    for (let i = 0; i < 21; i++) ultimo = (await rascunho(pedido())).status;
    expect(ultimo).toBe(429);
  });

  it("rascunho não grava aviso nem enfileira", async () => {
    await rascunho(pedido());
    expect(aviso.estado.criados).toHaveLength(0);
  });
});

describe("envio, histórico e detalhe", () => {
  beforeEach(() => falsas.entrarComo("dono"));

  it("cria o aviso e responde 202 com os títulos, sem texto", async () => {
    aviso.estado.aviso = avisoDoBanco();
    const r = await postar(envio({ editado: true, origemDoTexto: "reserva" }));
    expect(r.status).toBe(202);
    const { dados: d } = await r.json();
    expect(d.id).toBe(AVISO);
    expect(d.situacao).toBe("pedido");
    expect(d.itens[0].titulo).toBe("Classificação incompatível ou ausente");
    expect(d).not.toHaveProperty("texto");
    expect(aviso.estado.criados[0]).toMatchObject({
      idRequisicao: CHAVE,
      origem: "reserva",
      editado: true,
      canal: "whatsapp",
    });
  });

  it("a mesma Idempotency-Key duas vezes cria um aviso só", async () => {
    aviso.estado.aviso = avisoDoBanco();
    await postar(envio());
    await postar(envio());
    expect(aviso.estado.criados).toHaveLength(1);
  });

  it("lista no envelope com paginação, e o detalhe traz o texto", async () => {
    aviso.estado.aviso = avisoDoBanco();
    const l = await (await listar(requisicao("/api/v1/avisos?causaId=" + CAUSA), nada)).json();
    expect(l.dados).toHaveLength(1);
    expect(l.paginacao).toMatchObject({ total: 1, pagina: 1, porPagina: 20 });
    expect(l.dados[0]).not.toHaveProperty("texto");
    const d = await (
      await detalhe(requisicao(`/api/v1/avisos/${AVISO}`), comParametros({ id: AVISO }))
    ).json();
    expect(d.dados.texto).toBe("Texto do aviso");
    expect(
      (await detalhe(requisicao(`/api/v1/avisos/${ID}`), comParametros({ id: ID }))).status,
    ).toBe(404);
  });

  it("filtro desconhecido na lista é 400", async () => {
    expect((await listar(requisicao("/api/v1/avisos?foo=1"), nada)).status).toBe(400);
  });
});
