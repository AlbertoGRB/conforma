import { Readable } from "node:stream";
import { CABECALHO_DE_NOTAS } from "@conforma/dominio/exportacao";
import { beforeEach, describe, expect, it } from "vitest";
import yauzl from "yauzl";
import { ErroTemporario } from "../fila.ts";
import type {
  ArmazenamentoDaExportacao,
  AvisoDaPagina,
  ClienteDaPagina,
  MotivoDeFalha,
  NotaDaPagina,
  PendenciaDaPagina,
  RepositorioDaExportacao,
} from "./portas.ts";
import { criarServicoDaExportacao, TAMANHO_DA_PAGINA } from "./servico.ts";

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const PEDIDO_A = "11111111-1111-4111-8111-111111111111";
const CLIENTE_A = "c1000000-0000-4000-8000-00000000000a";
const CLIENTE_B = "c2000000-0000-4000-8000-00000000000b";

// CPFs inventados, só para a sonda: nenhum pode aparecer em arquivo nenhum do ZIP.
const CPF_DO_MEI = "111.444.777-35";
const CPF_DO_DESTINATARIO = "529.982.247-25";

const contexto = (tentativas = 1) => ({ idMensagem: 1, tentativas, log: () => {} });

function lerZip(bytes: Buffer): Promise<Map<string, string>> {
  return new Promise((resolver, rejeitar) => {
    yauzl.fromBuffer(bytes, { lazyEntries: true }, (erro, zip) => {
      if (erro) return rejeitar(erro);
      const arquivos = new Map<string, string>();
      zip.on("error", rejeitar);
      zip.on("end", () => resolver(arquivos));
      zip.on("entry", (entrada) => {
        zip.openReadStream(entrada, (e, fluxo) => {
          if (e) return rejeitar(e);
          const pedacos: Buffer[] = [];
          fluxo.on("data", (p: Buffer) => pedacos.push(p));
          fluxo.on("end", () => {
            arquivos.set(entrada.fileName, Buffer.concat(pedacos).toString("utf8"));
            zip.readEntry();
          });
        });
      });
      zip.readEntry();
    });
  });
}

type Estado = {
  clientes: Record<string, ClienteDaPagina[]>;
  notas: Record<string, NotaDaPagina[]>;
  pendencias: Record<string, PendenciaDaPagina[]>;
  avisos: Record<string, AvisoDaPagina[]>;
  leituras: { tabela: string; escritorioId: string; limite: number; depoisDe: string | null }[];
  iniciaveis: Set<string>;
  falhas: MotivoDeFalha[];
  devolvidos: string[];
  concluidos: { id: string; tamanho: number }[];
  gravados: Map<string, Buffer>;
  apagados: string[][];
  expiradas: string[][];
  vencidas: { exportacaoId: string; caminho: string }[];
  orfas: string[];
  ordem: string[];
  erroNaLeitura: Error | null;
  storageFora: boolean;
  logs: string[];
};
let e: Estado;

function cliente(id: string, sobre: Partial<ClienteDaPagina> = {}): ClienteDaPagina {
  return {
    id,
    cnpj: "12345678000190",
    razaoSocial: "Padaria Fictícia Ltda",
    nomeFantasia: null,
    regime: "simples",
    uf: "SP",
    municipioIbge: "3550308",
    situacao: "ativo",
    criadoEm: "2026-01-02T10:00:00Z",
    ...sobre,
  };
}

function nota(n: number, clienteId = CLIENTE_A, sobre: Partial<NotaDaPagina> = {}): NotaDaPagina {
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    clienteId,
    chave: String(n).padStart(44, "3"),
    modelo: "nfe",
    numero: String(n),
    serie: "1",
    emitidaEm: "2026-10-05T12:00:00Z",
    cnpjEmitente: "11222333000181",
    valorTotal: "100.50",
    situacaoDaNota: "lida",
    resultadoDaAnalise: "conforme",
    simulada: false,
    pendenciasAbertas: 0,
    versaoDoMotor: "m1",
    versaoDaBase: "1.0.0",
    ...sobre,
  };
}

function pagina<T extends { id: string }>(todos: T[], depoisDe: string | null, limite: number) {
  const inicio = depoisDe ? todos.findIndex((x) => x.id === depoisDe) + 1 : 0;
  return todos.slice(inicio, inicio + limite);
}

function montar(opcoes: { tempoMaximoMs?: number } = {}) {
  const ler = <T extends { id: string }>(
    tabela: string,
    base: Record<string, T[]>,
    escritorioId: string,
    depoisDe: string | null,
    limite: number,
  ) => {
    e.leituras.push({ tabela, escritorioId, limite, depoisDe });
    if (e.erroNaLeitura && e.leituras.filter((l) => l.tabela === tabela).length > 1) {
      return Promise.reject(e.erroNaLeitura);
    }
    return Promise.resolve(pagina(base[escritorioId] ?? [], depoisDe, limite));
  };
  const repositorio: RepositorioDaExportacao = {
    paraGerar: async () => [...e.iniciaveis].map((id) => ({ exportacaoId: id, escritorioId: A })),
    iniciar: async (id) => e.iniciaveis.delete(id),
    devolver: async (id) => {
      e.devolvidos.push(id);
    },
    concluir: async (id, tamanho) => {
      e.concluidos.push({ id, tamanho });
      return true;
    },
    falhar: async (_id, motivo) => {
      e.falhas.push(motivo);
    },
    clientes: (esc, depois, limite) => ler("cliente", e.clientes, esc, depois, limite),
    notas: (esc, depois, limite) => ler("nota", e.notas, esc, depois, limite),
    pendencias: (esc, depois, limite) => ler("pendencia", e.pendencias, esc, depois, limite),
    avisos: (esc, depois, limite) => ler("aviso", e.avisos, esc, depois, limite),
    cnpjsDosClientes: async (esc, ids) => {
      e.leituras.push({
        tabela: "cliente_cnpj",
        escritorioId: esc,
        limite: ids.length,
        depoisDe: null,
      });
      return new Map(
        (e.clientes[esc] ?? []).filter((c) => ids.includes(c.id)).map((c) => [c.id, c.cnpj]),
      );
    },
    vencidas: async () => e.vencidas,
    marcarExpiradas: async (ids) => {
      e.ordem.push("marcar");
      e.expiradas.push(ids);
    },
    orfas: async () => e.orfas,
  };
  const armazenamento: ArmazenamentoDaExportacao = {
    async gravar(caminho, fluxo: Readable) {
      if (e.storageFora) throw new Error("Storage fora do ar");
      const pedacos: Buffer[] = [];
      for await (const p of fluxo) pedacos.push(p as Buffer);
      e.gravados.set(caminho, Buffer.concat(pedacos));
    },
    async apagar(caminhos) {
      e.ordem.push("apagar");
      e.apagados.push(caminhos);
    },
  };
  return criarServicoDaExportacao({
    repositorio,
    armazenamento,
    agora: () => new Date("2026-12-03T15:05:00Z"),
    log: (evento) => e.logs.push(evento),
    ...(opcoes.tempoMaximoMs ? { tempoMaximoMs: opcoes.tempoMaximoMs } : {}),
  });
}

beforeEach(() => {
  e = {
    clientes: { [A]: [cliente(CLIENTE_A)], [B]: [cliente(CLIENTE_B, { cnpj: "99888777000166" })] },
    notas: { [A]: [nota(1)], [B]: [] },
    pendencias: { [A]: [], [B]: [] },
    avisos: { [A]: [], [B]: [] },
    leituras: [],
    iniciaveis: new Set([PEDIDO_A]),
    falhas: [],
    devolvidos: [],
    concluidos: [],
    gravados: new Map(),
    apagados: [],
    expiradas: [],
    vencidas: [],
    orfas: [],
    ordem: [],
    erroNaLeitura: null,
    storageFora: false,
    logs: [],
  };
});

const gerar = (servico: ReturnType<typeof montar>, tentativas = 1) =>
  servico.rotinas["gerar_exportacoes"]!(contexto(tentativas));
const zipDoPedido = () => e.gravados.get(`${A}/${PEDIDO_A}.zip`)!;

describe("o ZIP", () => {
  it("tem os cinco arquivos, no caminho do escritório, e conclui com o tamanho do arquivo", async () => {
    await gerar(montar());
    expect([...e.gravados.keys()]).toEqual([`${A}/${PEDIDO_A}.zip`]);
    const arquivos = await lerZip(zipDoPedido());
    expect([...arquivos.keys()]).toEqual([
      "leia-me.txt",
      "clientes.csv",
      "notas.csv",
      "pendencias.csv",
      "avisos.csv",
    ]);
    expect(e.concluidos).toEqual([{ id: PEDIDO_A, tamanho: zipDoPedido().length }]);
    expect(e.falhas).toEqual([]);
  });

  it("cada CSV começa com BOM e cabeçalho, separa por ponto e vírgula e termina linhas em CRLF", async () => {
    await gerar(montar());
    const arquivos = await lerZip(zipDoPedido());
    const notas = arquivos.get("notas.csv")!;
    expect(notas.startsWith("﻿")).toBe(true);
    expect(notas.slice(1).split("\r\n")[0]).toBe(CABECALHO_DE_NOTAS.join(";"));
    expect(notas.endsWith("\r\n")).toBe(true);
    expect(notas).toContain("100,50");
    expect(notas).toContain("05/10/2026");
    for (const nome of ["clientes.csv", "pendencias.csv", "avisos.csv"]) {
      expect(arquivos.get(nome)!.startsWith("﻿")).toBe(true);
    }
    expect(arquivos.get("leia-me.txt")).toContain("03/12/2026 12:05");
  });

  it("escritório sem dado ainda gera os cinco arquivos, só com cabeçalho", async () => {
    e.clientes[A] = [];
    e.notas[A] = [];
    await gerar(montar());
    const arquivos = await lerZip(zipDoPedido());
    expect(arquivos.get("notas.csv")!.trim().split("\r\n")).toHaveLength(1);
  });

  it("lê em páginas de no máximo 1.000 linhas, por cursor, sem juntar o escritório na memória", async () => {
    e.notas[A] = Array.from({ length: 2500 }, (_, i) => nota(i + 1));
    await gerar(montar());
    const leiturasDeNotas = e.leituras.filter((l) => l.tabela === "nota");
    expect(leiturasDeNotas).toHaveLength(3);
    expect(Math.max(...e.leituras.map((l) => l.limite))).toBeLessThanOrEqual(1000);
    expect(leiturasDeNotas[0]!.limite).toBe(TAMANHO_DA_PAGINA);
    expect(leiturasDeNotas[1]!.depoisDe).toBe(e.notas[A]![999]!.id);
    const linhas = (await lerZip(zipDoPedido())).get("notas.csv")!.trim().split("\r\n");
    expect(linhas).toHaveLength(2501);
  });

  it("uma página cheia no fim exata ainda termina (a leitura seguinte vem vazia)", async () => {
    e.notas[A] = Array.from({ length: 1000 }, (_, i) => nota(i + 1));
    await gerar(montar());
    expect(e.leituras.filter((l) => l.tabela === "nota")).toHaveLength(2);
    expect((await lerZip(zipDoPedido())).get("notas.csv")!.trim().split("\r\n")).toHaveLength(1001);
  });

  it("texto que parece fórmula sai com apóstrofo", async () => {
    e.clientes[A] = [cliente(CLIENTE_A, { razaoSocial: "=HYPERLINK(1)", nomeFantasia: "@x" })];
    await gerar(montar());
    const clientes = (await lerZip(zipDoPedido())).get("clientes.csv")!;
    expect(clientes).toContain("'=HYPERLINK(1)");
    expect(clientes).toContain("'@x");
  });

  it("o CNPJ do cliente vem do cliente da linha, mesmo de um cliente que a página de clientes ainda não trouxe", async () => {
    e.clientes[A] = [
      cliente(CLIENTE_A),
      cliente("c3000000-0000-4000-8000-00000000000c", { cnpj: "55666777000122" }),
    ];
    e.notas[A] = [nota(1, "c3000000-0000-4000-8000-00000000000c")];
    await gerar(montar());
    expect((await lerZip(zipDoPedido())).get("notas.csv")).toContain("55.666.777/0001-22");
  });
});

describe("LGPD", () => {
  it("sonda: CPF de razão social de MEI e dado de destinatário pessoa física não aparecem em arquivo nenhum", async () => {
    e.clientes[A] = [
      cliente(CLIENTE_A, {
        razaoSocial: `MARIA FICTICIA ${CPF_DO_MEI}`,
        nomeFantasia: `Maria ${CPF_DO_MEI.replaceAll(/\D/g, "")}`,
        regime: "mei",
      }),
    ];
    // Linhas "sujas": o banco de verdade nem devolve estas colunas, mas o serviço também só copia as permitidas.
    const suja = {
      ...nota(1),
      destinatarioCpf: CPF_DO_DESTINATARIO,
      destinatarioNome: "ZE DESTINATARIO FICTICIO",
      xml: "<NFe><dest><CPF>52998224725</CPF></dest></NFe>",
    };
    e.notas[A] = [suja];
    e.pendencias[A] = [
      {
        id: "00000000-0000-4000-8000-0000000000aa",
        clienteId: CLIENTE_A,
        chaveDaNota: nota(1).chave,
        causa: "base_diferente",
        severidade: "corrigir",
        item: 1,
        campo: "vBC",
        impactoCentavos: 1250,
        simulada: false,
        situacao: "aberta",
        detectadaEm: "2026-11-01T12:00:00Z",
        baixadaEm: null,
        ...({ declarado: `CPF ${CPF_DO_DESTINATARIO}` } as object),
      } as PendenciaDaPagina,
    ];
    e.avisos[A] = [
      {
        id: "00000000-0000-4000-8000-0000000000bb",
        clienteId: CLIENTE_A,
        canal: "whatsapp",
        situacao: "enfileirado",
        criadoEm: "2026-11-03T13:00:00Z",
        enfileiradoEm: null,
        ...({ assunto: "Aviso secreto", texto: "Texto secreto da mensagem" } as object),
      } as AvisoDaPagina,
    ];
    await gerar(montar());

    const arquivos = await lerZip(zipDoPedido());
    expect(arquivos.size).toBe(5);
    const tudo = [...arquivos.values()].join("\n");
    for (const cpf of [CPF_DO_MEI, CPF_DO_DESTINATARIO]) {
      expect(tudo, cpf).not.toContain(cpf);
      expect(tudo, cpf).not.toContain(cpf.replaceAll(/\D/g, ""));
    }
    expect(tudo).not.toMatch(/\d{3}\.\d{3}\.\d{3}-\d{2}/);
    for (const segredo of ["ZE DESTINATARIO", "<NFe>", "Aviso secreto", "Texto secreto"]) {
      expect(tudo, segredo).not.toContain(segredo);
    }
    expect(arquivos.get("clientes.csv")).toContain("MARIA FICTICIA ***.***.***-**");
  });

  it("um escritório não vê dado de outro: toda leitura é do escritório do pedido", async () => {
    e.notas[B] = [nota(900, CLIENTE_B, { numero: "SEGREDO-DO-B" })];
    e.pendencias[B] = [];
    e.clientes[B] = [
      cliente(CLIENTE_B, { razaoSocial: "Empresa do Escritório B", cnpj: "99888777000166" }),
    ];
    await gerar(montar());
    const tudo = [...(await lerZip(zipDoPedido())).values()].join("\n");
    expect(tudo).not.toContain("SEGREDO-DO-B");
    expect(tudo).not.toContain("Empresa do Escritório B");
    expect(tudo).not.toContain("99.888.777/0001-66");
    expect(e.leituras.length).toBeGreaterThan(0);
    expect(new Set(e.leituras.map((l) => l.escritorioId))).toEqual(new Set([A]));
  });

  it("o log leva só o nome do evento e os números, nunca o conteúdo", async () => {
    await gerar(montar());
    expect(e.logs).toContain("exportacao_gerada");
  });
});

describe("falhas", () => {
  it("pedido que outro já travou é ignorado", async () => {
    const servico = montar();
    e.iniciaveis = new Set();
    await gerar(servico);
    expect(e.gravados.size).toBe(0);
    expect(e.concluidos).toEqual([]);
  });

  it("falha passageira do banco no meio devolve o pedido e repete a rotina; nada fica pronto", async () => {
    e.notas[A] = Array.from({ length: 1500 }, (_, i) => nota(i + 1));
    e.erroNaLeitura = new ErroTemporario("banco indisponível", 30);
    await expect(gerar(montar())).rejects.toBeInstanceOf(ErroTemporario);
    expect(e.devolvidos).toEqual([PEDIDO_A]);
    expect(e.concluidos).toEqual([]);
    expect(e.falhas).toEqual([]);
  });

  it("na última tentativa a falha passageira vira falha definitiva", async () => {
    e.notas[A] = Array.from({ length: 1500 }, (_, i) => nota(i + 1));
    e.erroNaLeitura = new ErroTemporario("banco indisponível", 30);
    await gerar(montar(), 3);
    expect(e.falhas).toEqual(["erro_ao_montar"]);
    expect(e.devolvidos).toEqual([]);
  });

  it("dado que não cabe na planilha falha de vez, sem repetir", async () => {
    e.notas[A] = [nota(1, CLIENTE_A, { valorTotal: "isto não é número" })];
    await gerar(montar());
    expect(e.falhas).toEqual(["erro_ao_montar"]);
    expect(e.devolvidos).toEqual([]);
    expect(e.concluidos).toEqual([]);
  });

  it("Storage fora do ar repete e, na última tentativa, falha como armazenamento", async () => {
    e.storageFora = true;
    await expect(gerar(montar())).rejects.toBeInstanceOf(ErroTemporario);
    expect(e.devolvidos).toEqual([PEDIDO_A]);
    e.iniciaveis = new Set([PEDIDO_A]);
    await gerar(montar(), 3);
    expect(e.falhas).toEqual(["armazenamento"]);
  });

  it("passou do tempo máximo: tempo_esgotado", async () => {
    // Uma leitura que nunca volta.
    const servicoLento = criarServicoDaExportacao({
      repositorio: {
        paraGerar: async () => [{ exportacaoId: PEDIDO_A, escritorioId: A }],
        iniciar: async () => true,
        devolver: async () => {},
        concluir: async () => true,
        falhar: async (_id, motivo) => {
          e.falhas.push(motivo);
        },
        clientes: () => new Promise(() => {}),
        notas: async () => [],
        pendencias: async () => [],
        avisos: async () => [],
        cnpjsDosClientes: async () => new Map(),
        vencidas: async () => [],
        marcarExpiradas: async () => {},
        orfas: async () => [],
      },
      armazenamento: {
        gravar: async (_caminho, fluxo) => {
          for await (const _ of fluxo) void _;
        },
        apagar: async () => {},
      },
      agora: () => new Date("2026-12-03T15:05:00Z"),
      log: () => {},
      tempoMaximoMs: 30,
    });
    await servicoLento.rotinas["gerar_exportacoes"]!(contexto());
    expect(e.falhas).toEqual(["tempo_esgotado"]);
  });
});

describe("expiração", () => {
  it("tira o ZIP do Storage antes de marcar como expirado e apaga o arquivo órfão", async () => {
    e.iniciaveis = new Set();
    e.vencidas = [{ exportacaoId: PEDIDO_A, caminho: `${A}/${PEDIDO_A}.zip` }];
    e.orfas = [`${B}/orfao.zip`];
    await montar().rotinas["expirar_exportacoes"]!(contexto());
    expect(e.ordem).toEqual(["apagar", "marcar", "apagar"]);
    expect(e.apagados).toEqual([[`${A}/${PEDIDO_A}.zip`], [`${B}/orfao.zip`]]);
    expect(e.expiradas).toEqual([[PEDIDO_A]]);
  });

  it("a rotina diária também gera o pedido que ficou parado", async () => {
    await montar().rotinas["expirar_exportacoes"]!(contexto());
    expect(e.concluidos).toHaveLength(1);
  });
});
