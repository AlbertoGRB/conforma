import { compor, montarDados, type DadosDoRelatorio } from "@conforma/dominio/relatorio";
import { beforeEach, describe, expect, it } from "vitest";
import { lerPdf } from "./extrair-texto.ts";
import { criarGeradorDePdf } from "./gerador.ts";
import { pngDeRuido } from "./imagens-de-prova.ts";
import type {
  ArmazenamentoDoRelatorio,
  ContextoDoRelatorio,
  GeradorDePdf,
  MotivoDeFalha,
  RepositorioDoRelatorio,
} from "./portas.ts";
import { criarServicoDoRelatorio } from "./servico.ts";

const ESC = "11111111-1111-4111-8111-111111111111";
const REL = "22222222-2222-4222-8222-222222222222";
const CLI = "33333333-3333-4333-8333-333333333333";

function retrato(
  sobre: Partial<Parameters<typeof montarDados>[1]> = {},
  logoCaminho: string | null = null,
): DadosDoRelatorio {
  const r = montarDados(
    {
      placar: {
        notasConferidas: 412,
        conformidadeBp: 8620,
        abertas: 9,
        corrigidas: 48,
        ignoradas: 0,
        porSeveridade: {
          bloqueia: { apontadas: 2 },
          corrigir: { apontadas: 7 },
          revisar: { apontadas: 0 },
        },
        naoApuradas: 3,
        simuladas: 0,
        foraDaReforma: 0,
        semAnalise: 0,
        valorEmJogo: "1234.56",
        valorEmJogo2027: null,
        valorConferido: null,
      },
      anterior: { competencia: "2026-09", conformidadeBp: 8400 },
      causas: [
        {
          codigo: "base_diferente",
          severidade: "corrigir",
          simulado: false,
          notasAbertas: 9,
          valorEmJogo: "1234.56",
          exemplo: { titulo: "Base", orientacao: "Ajuste" },
        },
      ],
      faltando: [],
      notas: { itens: [], total: 0 },
      versaoRegras: "1.0.0",
      versaoMotor: null,
    },
    {
      agora: "2026-11-25T15:30:00.000Z",
      competencia: "2026-10",
      linguagem: "dono",
      secoes: ["resumo", "valor_em_jogo", "pendencias"],
      escritorio: { nome: "Contábil Ação", corMarca: "#1D3A6E", logoCaminho },
      cliente: {
        razaoSocial: "Padaria Fictícia Ltda",
        nomeFantasia: null,
        regime: "simples",
        cnpj: "12345678000190",
      },
      recado: { texto: "Bom mês para vocês.", origem: "reserva" },
      ...sobre,
    },
  );
  if ("recusa" in r) throw new Error(r.recusa);
  return r;
}

describe("gerador de PDF sobre compor", () => {
  it("o texto extraído traz os mesmos números e o nome do cliente, e a página N de M", async () => {
    const d = retrato();
    const { bytes, paginas } = await criarGeradorDePdf().gerar(compor(d), {
      corHex: d.escritorio.corHex,
      logo: null,
      nome: d.escritorio.nome,
    });
    const texto = (await lerPdf(Buffer.from(bytes))).paginas.join("\n");
    for (const esperado of [
      "86,2%",
      "R$ 1.234,56",
      "Padaria Fictícia Ltda",
      "12.345.678/0001-90",
      "Em setembro era 84,0%",
      "Bom mês para vocês.",
      `Página 1 de ${paginas}`,
      "ainda não puderam ser conferidas automaticamente",
    ]) {
      expect(texto, esperado).toContain(esperado);
    }
  });

  it("a marca do escritório sai no PDF: nome, cor e logo; sem logo, as iniciais na cor", async () => {
    const d = retrato({}, "a/logo.png");
    const gerador = criarGeradorDePdf();
    const marca = { corHex: d.escritorio.corHex, nome: d.escritorio.nome };

    const comLogo = await lerPdf(
      Buffer.from(
        (await gerador.gerar(compor(d), { ...marca, logo: { bytes: pngDeRuido(32), tipo: "png" } }))
          .bytes,
      ),
    );
    expect(comLogo.paginas[0]).toContain("Contábil Ação");
    expect(comLogo.metadados.Author).toBe("Contábil Ação");
    expect(comLogo.imagensNaPrimeira).toBe(1);
    expect(comLogo.coresNaPrimeira).toContain("#1d3a6e");

    const semLogo = await lerPdf(
      Buffer.from((await gerador.gerar(compor(retrato()), { ...marca, logo: null })).bytes),
    );
    expect(semLogo.imagensNaPrimeira).toBe(0);
    expect(semLogo.paginas[0]).toContain("CA");
    expect(semLogo.coresNaPrimeira).toContain("#1d3a6e");
  });

  it("logo PNG entra; logo corrompido sai com iniciais e aviso, sem derrubar", async () => {
    const d = retrato({}, "a/logo.png");
    const gerador = criarGeradorDePdf();
    const ok = await gerador.gerar(compor(d), {
      corHex: d.escritorio.corHex,
      logo: { bytes: pngDeRuido(32), tipo: "png" },
      nome: "x",
    });
    expect(ok.logoOmitido).toBe(false);
    const ruim = await gerador.gerar(compor(d), {
      corHex: d.escritorio.corHex,
      logo: { bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]), tipo: "png" },
      nome: "x",
    });
    expect(ruim.logoOmitido).toBe(true);
    expect(Buffer.from(ruim.bytes).subarray(0, 5).toString("latin1")).toBe("%PDF-");
  });
});

type Estado = {
  ctx: ContextoDoRelatorio | null;
  gravacoes: string[];
  falhas: MotivoDeFalha[];
  concluidos: number;
  logs: string[];
  armazenamentoFora: boolean;
  tamanho: number;
  logosLidos: string[];
  apagados: string[][];
  orfaos: string[];
  ordem: string[];
};
let e: Estado;
let servico: ReturnType<typeof criarServicoDoRelatorio>;

function montarServico(gerador?: GeradorDePdf, tempoMaximoMs?: number) {
  const repositorio: RepositorioDoRelatorio = {
    contexto: async () => e.ctx,
    iniciar: async () => {
      if (e.ctx?.situacao === "na_fila") {
        e.ctx.situacao = "gerando";
        return true;
      }
      return false;
    },
    concluir: async () => {
      e.concluidos += 1;
      if (e.ctx) e.ctx.situacao = "pronto";
      return true;
    },
    falhar: async (_id, motivo) => void e.falhas.push(motivo),
    limpar: async () => [{ relatorioId: REL, caminho: "velho.pdf" }],
    marcarApagados: async () => void e.ordem.push("marcar"),
    orfaos: async () => e.orfaos,
  };
  const armazenamento: ArmazenamentoDoRelatorio = {
    lerLogo: async (caminho) => {
      e.logosLidos.push(caminho);
      return null;
    },
    gravar: async (caminho) => {
      if (e.armazenamentoFora) throw new Error("fora");
      e.gravacoes.push(caminho);
    },
    apagar: async (caminhos) => {
      e.apagados.push(caminhos);
      e.ordem.push("apagar");
    },
  };
  return criarServicoDoRelatorio({
    repositorio,
    armazenamento,
    gerador: gerador ?? {
      gerar: async () => ({ bytes: new Uint8Array(e.tamanho), paginas: 2, logoOmitido: false }),
    },
    agora: () => new Date("2026-11-25T12:00:00Z"),
    log: (evento, campos) => void e.logs.push(`${evento} ${JSON.stringify(campos ?? {})}`),
    ...(tempoMaximoMs ? { tempoMaximoMs } : {}),
  });
}
const mensagem = { relatorioId: REL, escritorioId: ESC, idRequisicao: "r" };
const cx = (tentativas = 1) => ({ idMensagem: 1, tentativas, log: () => undefined });

beforeEach(() => {
  e = {
    ctx: {
      situacao: "na_fila",
      escritorioId: ESC,
      clienteId: CLI,
      dados: JSON.parse(JSON.stringify(retrato())),
      podeEscrever: true,
    },
    gravacoes: [],
    falhas: [],
    concluidos: 0,
    logs: [],
    armazenamentoFora: false,
    tamanho: 1000,
    logosLidos: [],
    apagados: [],
    orfaos: [],
    ordem: [],
  };
  servico = montarServico();
});

describe("consumidor do relatório", () => {
  it("a mesma mensagem duas vezes gera um PDF só, no caminho esperado", async () => {
    await servico.processar(mensagem, cx());
    await servico.processar(mensagem, cx());
    expect(e.concluidos).toBe(1);
    expect(e.gravacoes).toEqual([`${ESC}/${CLI}/${REL}.pdf`]);
  });

  it("ignora o que não está na fila e o relatório de outro escritório", async () => {
    e.ctx!.situacao = "pronto";
    await servico.processar(mensagem, cx());
    e.ctx!.situacao = "na_fila";
    await servico.processar(
      { ...mensagem, escritorioId: "44444444-4444-4444-8444-444444444444" },
      cx(),
    );
    expect(e.concluidos + e.gravacoes.length + e.falhas.length).toBe(0);
  });

  it("conta suspensa marca falhou com conta_sem_acesso", async () => {
    e.ctx!.podeEscrever = false;
    await servico.processar(mensagem, cx());
    expect(e.falhas).toEqual(["conta_sem_acesso"]);
    expect(e.gravacoes).toHaveLength(0);
  });

  it("armazenamento fora do ar volta com espera crescente e, esgotadas as tentativas, falha", async () => {
    e.armazenamentoFora = true;
    for (const [tentativa, espera] of [
      [1, 30],
      [2, 60],
      [3, 120],
    ] as const) {
      e.ctx!.situacao = tentativa === 1 ? "na_fila" : "gerando";
      await expect(servico.processar(mensagem, cx(tentativa))).rejects.toMatchObject({
        esperaSegundos: espera,
      });
    }
    e.ctx!.situacao = "gerando";
    await servico.processar(mensagem, cx(5));
    expect(e.falhas).toEqual(["armazenamento"]);
  });

  it("gerando parado é retomado quando o banco devolve a mensagem à fila", async () => {
    e.ctx!.situacao = "na_fila";
    await servico.processar(mensagem, cx());
    expect(e.concluidos).toBe(1);
  });

  it("PDF acima de 5 MB falha sem gravar; tempo esgotado também", async () => {
    e.tamanho = 6 * 1024 * 1024;
    await servico.processar(mensagem, cx());
    expect(e.falhas).toEqual(["pdf_grande_demais"]);
    expect(e.gravacoes).toHaveLength(0);

    e.falhas = [];
    e.ctx!.situacao = "na_fila";
    const lento = montarServico({ gerar: () => new Promise(() => undefined) }, 20);
    await lento.processar(mensagem, cx());
    expect(e.falhas).toEqual(["tempo_esgotado"]);
  });

  it("erro do gerador vira erro_ao_montar e o log nunca leva o retrato nem o recado", async () => {
    const quebrado = montarServico({
      gerar: async () => {
        throw new Error("Padaria Fictícia Ltda quebrou");
      },
    });
    await quebrado.processar(mensagem, cx());
    await servico.processar({ ...mensagem }, cx());
    e.ctx!.situacao = "na_fila";
    await servico.processar(mensagem, cx());
    expect(e.falhas).toEqual(["erro_ao_montar"]);
    const log = e.logs.join("\n");
    for (const proibido of ["Padaria", "12345678000190", "Bom mês", "quebrou"])
      expect(log).not.toContain(proibido);
  });

  it("só baixa o logo da pasta do próprio escritório; outro caminho vira PDF sem logo e o log não leva o caminho", async () => {
    const alheio = "55555555-5555-4555-8555-555555555555/logo.png";
    for (const caminho of [alheio, `${ESC}/../${alheio}`, ESC, `${ESC}x/logo.png`]) {
      e.logosLidos = [];
      e.logs = [];
      e.ctx = { ...e.ctx!, situacao: "na_fila", dados: retrato({}, caminho) };
      await servico.processar(mensagem, cx());
      expect(e.logosLidos).toEqual([]);
      const log = e.logs.join("\n");
      expect(log).toContain("logo_recusado");
      expect(log).toContain(REL);
      expect(log).not.toContain("55555555");
      expect(log).not.toContain("logo.png");
    }
    e.logosLidos = [];
    e.ctx = { ...e.ctx!, situacao: "na_fila", dados: retrato({}, `${ESC}/logo.png`) };
    await servico.processar(mensagem, cx());
    expect(e.logosLidos).toEqual([`${ESC}/logo.png`]);
  });

  it("a retenção apaga do Storage antes de marcar no banco", async () => {
    await servico.rotinas.limpar_relatorios(cx());
    expect(e.logs.some((l) => l.startsWith("relatorios_apagados"))).toBe(true);
    expect(e.ordem).toEqual(["apagar", "marcar"]);
  });

  it("a retenção também apaga pela API do Storage o PDF que ficou sem linha", async () => {
    e.orfaos = ["a/b/orfao-1.pdf", "a/b/orfao-2.pdf"];
    await servico.rotinas.limpar_relatorios(cx());
    expect(e.apagados).toContainEqual(["a/b/orfao-1.pdf", "a/b/orfao-2.pdf"]);
    const log = e.logs.join(" | ");
    expect(log).toContain("relatorios_orfaos_apagados");
    expect(log).not.toContain("orfao-1");
  });
});
