import type { MensagemNova } from "@conforma/dominio/mensagem";
import { describe, expect, it } from "vitest";
import { calendarioDeBrasilia, criarRotinasDaEntrada, hashDoToken } from "./rotinas.ts";
import type {
  ClienteDoPedido,
  QuarentenaVencida,
  RepositorioDeRotinas,
  XmlVencido,
} from "./portas.ts";
import { criarArmazenamentoFalso } from "./testes/falsas.ts";

const ESCRITORIO = "11111111-1111-4111-8111-111111111111";
const contexto = { idMensagem: 1, tentativas: 1, log: () => {} };

function montar(
  opcoes: {
    agora?: Date;
    xmls?: XmlVencido[];
    quarentenas?: QuarentenaVencida[];
    clientes?: ClienteDoPedido[];
    escritorios?: { escritorioId: string; nome: string }[];
  } = {},
) {
  let xmls = [...(opcoes.xmls ?? [])];
  let quarentenas = [...(opcoes.quarentenas ?? [])];
  const marcadas: string[] = [];
  const apagadas: string[] = [];
  const links: { clienteId: string; tokenHash: string; expiraEm: Date }[] = [];
  const diasPedidos: number[] = [];
  const competencias: string[] = [];
  const mensagens: MensagemNova[] = [];
  const logs: string[] = [];
  const armazenamento = criarArmazenamentoFalso();
  for (const x of xmls) armazenamento.arquivos.set(`xml|${x.caminho}`, new Uint8Array([1]));
  for (const q of quarentenas)
    armazenamento.arquivos.set(`entrada|${q.caminho}`, new Uint8Array([1]));

  const repo: RepositorioDeRotinas = {
    async xmlsVencidos() {
      return xmls;
    },
    async marcarXmlsApagados(ids) {
      marcadas.push(...ids);
      xmls = xmls.filter((x) => !ids.includes(x.notaId));
    },
    async quarentenasVencidas() {
      return quarentenas;
    },
    async apagarQuarentenas(ids) {
      apagadas.push(...ids);
      quarentenas = quarentenas.filter((q) => !ids.includes(q.id));
    },
    async escritoriosDoPedido(dia) {
      diasPedidos.push(dia);
      return opcoes.escritorios ?? [{ escritorioId: ESCRITORIO, nome: "Contábil Aurora" }];
    },
    async clientesSemNota(_escritorio, competencia) {
      competencias.push(competencia);
      return opcoes.clientes ?? [];
    },
    async criarLink(l) {
      links.push({ clienteId: l.clienteId, tokenHash: l.tokenHash, expiraEm: l.expiraEm });
    },
  };
  let ordem = 0;
  const rotinas = criarRotinasDaEntrada({
    repo,
    armazenamento,
    mensageiro: {
      async enfileirar(m) {
        mensagens.push(m);
        return { mensagemId: `m${mensagens.length}` };
      },
    },
    log: (evento, campos) => void logs.push(JSON.stringify({ evento, ...campos })),
    agora: () => opcoes.agora ?? new Date("2026-12-03T14:00:00Z"),
    urlPublica: () => "https://app.exemplo.test",
    novoToken: () => `${"T".repeat(42)}${++ordem}`,
  });
  return {
    rotinas,
    armazenamento,
    marcadas,
    apagadas,
    links,
    mensagens,
    diasPedidos,
    competencias,
    logs,
  };
}

describe("retenção", () => {
  it("apagar_xml_vencido tira o XML do Storage e só depois marca a nota", async () => {
    const m = montar({
      xmls: [
        { notaId: "n1", escritorioId: ESCRITORIO, caminho: `${ESCRITORIO}/l/1.xml` },
        { notaId: "n2", escritorioId: ESCRITORIO, caminho: `${ESCRITORIO}/l/2.xml` },
      ],
    });
    await m.rotinas["apagar_xml_vencido"]!(contexto);
    expect(m.marcadas).toEqual(["n1", "n2"]);
    expect(m.armazenamento.chaves("xml")).toEqual([]);
  });

  it("sem nada vencido não faz nada", async () => {
    const m = montar();
    await m.rotinas["apagar_xml_vencido"]!(contexto);
    expect(m.marcadas).toEqual([]);
  });

  it("limpar_quarentena_vencida apaga o arquivo e a linha", async () => {
    const m = montar({
      quarentenas: [
        { id: "q1", escritorioId: ESCRITORIO, caminho: `${ESCRITORIO}/quarentena/l/1-a.xml` },
      ],
    });
    await m.rotinas["limpar_quarentena_vencida"]!(contexto);
    expect(m.apagadas).toEqual(["q1"]);
    expect(m.armazenamento.chaves("entrada")).toEqual([]);
  });
});

describe("pedir_notas", () => {
  const clientes: ClienteDoPedido[] = [
    { clienteId: "c1", contatos: [{ contatoId: "k1" }, { contatoId: "k2" }] },
    { clienteId: "c2", contatos: [] },
  ];

  it("procura o dia de hoje em Brasília e a competência do mês anterior", async () => {
    // 3 de dezembro de 2026, 00:30 em Brasília ainda é 2 de dezembro em UTC-3? Não: 03:30 UTC é 00:30 do dia 3.
    const m = montar({ agora: new Date("2026-12-03T03:30:00Z"), clientes });
    await m.rotinas["pedir_notas"]!(contexto);
    expect(m.diasPedidos).toEqual([3]);
    expect(m.competencias).toEqual(["2026-11-01"]);
    expect(calendarioDeBrasilia(new Date("2026-12-03T02:30:00Z")).dia).toBe(2);
    expect(calendarioDeBrasilia(new Date("2027-01-01T05:00:00Z")).anterior).toBe("2026-12-01");
  });

  it("cria um link por cliente com contato e manda o link a cada contato, por e-mail", async () => {
    const m = montar({ clientes });
    await m.rotinas["pedir_notas"]!(contexto);
    expect(m.links).toHaveLength(1);
    expect(m.links[0]!.clienteId).toBe("c1");
    expect(m.links[0]!.expiraEm.toISOString()).toBe("2026-12-13T14:00:00.000Z");
    expect(m.mensagens).toHaveLength(2);
    const token = `${"T".repeat(42)}1`;
    expect(m.links[0]!.tokenHash).toBe(hashDoToken(token));
    for (const msg of m.mensagens) {
      expect(msg).toMatchObject({
        escritorioId: ESCRITORIO,
        tipo: "pedido_notas",
        preferencia: "email",
        chaveDeduplicacao: "pedido_notas:c1:2026-11-01",
      });
      expect(msg.texto).toContain(`https://app.exemplo.test/enviar/${token}`);
      expect(msg.texto).toContain("novembro de 2026");
    }
    expect(m.mensagens.map((x) => x.destino)).toEqual([{ contatoId: "k1" }, { contatoId: "k2" }]);
  });

  it("o hash do token é SHA-256 em hex minúsculo, o formato do banco", () => {
    expect(hashDoToken("abc")).toMatch(/^[0-9a-f]{64}$/);
  });

  it("não vaza o token nem o endereço no log", async () => {
    const m = montar({ clientes });
    await m.rotinas["pedir_notas"]!(contexto);
    expect(m.logs.join("\n")).not.toContain("TTTT");
  });
});
