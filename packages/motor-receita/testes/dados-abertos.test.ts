import { describe, expect, it } from "vitest";
import { criarLeitorDeDadosAbertos } from "../src/index.ts";
import {
  CONFIG,
  URL_REGIME,
  VERSAO_REGIME,
  dependenciasDeTeste,
  fetchSimulado,
  resposta,
  type Roteador,
} from "./apoio.ts";

const PREFIXO = `${URL_REGIME}/api/calculadora/dados-abertos`;

const classe = (codigo: string, nomenclatura: string) => ({
  codigo,
  descricao: `Classificação ${codigo}`,
  tipoAliquota: "Padrão",
  nomenclatura,
  descricaoTratamentoTributario: "Tributação integral",
  percentualReducaoCbs: 0,
  percentualReducaoIbsUf: 0,
  percentualReducaoIbsMun: 0,
  dataAtualizacao: "2026-10-01",
  tiposDfeClassificacao: [{ sigla: "NFS-e", descricao: "Nota Fiscal de Serviços", tipo: 91 }],
  campoNovoDoMotor: true,
});

const CORPOS: Record<string, unknown> = {
  "/classificacoes-tributarias/cbs-ibs": [classe("000001", "NBS ou NCM"), classe("400001", "NCM")],
  "/situacoes-tributarias/cbs-ibs": [
    {
      id: 1,
      codigo: "000",
      descricao: "Tributação integral",
      classificacoesTributarias: [{ codigo: "000001", descricao: "x" }],
    },
    {
      id: 2,
      codigo: "400",
      descricao: "Isenção",
      classificacoesTributarias: [{ codigo: "400001", descricao: "y" }],
    },
  ],
  "/fundamentacoes-legais": [
    {
      codigoClassificacaoTributaria: "000001",
      texto: "Regra Geral",
      textoCurto: "LC 214/2025",
      referenciaNormativa: "LIVRO I",
    },
  ],
  "/ncm/vigentes": [{ ncm: "22030000", descricao: "Bebidas" }],
  "/nbs/lista": [
    { codigo: "101011100", descricao: "Construção A" },
    { codigo: "101011200", descricao: "Construção B" },
  ],
  "/nbs-aplicaveis": [{ codigo: "101011100", descricao: "Construção A" }],
};

function roteador(sobrescrever: Record<string, () => ReturnType<Roteador>> = {}): Roteador {
  return (chamada) => {
    const url = new URL(chamada.url);
    const rota = url.pathname.replace("/api/calculadora/dados-abertos", "");
    const especial = sobrescrever[rota];
    if (especial) return especial();
    const corpo = CORPOS[rota];
    return corpo === undefined ? resposta(404, { title: "?" }) : resposta(200, corpo);
  };
}

function montar(rotear: Roteador) {
  const sim = fetchSimulado(rotear);
  const { deps, logs } = dependenciasDeTeste(sim.fetch);
  return { leitor: criarLeitorDeDadosAbertos(CONFIG, deps), sim, logs };
}

describe("leitor dos dados abertos do motor", () => {
  it("lê as tabelas pela data e junta tudo no formato do domínio", async () => {
    const { leitor, sim } = montar(roteador());
    const r = await leitor.tabelas("2026-12-03");
    if (!r.ok) throw new Error(JSON.stringify(r.erro));
    expect(r.dados.versao).toEqual({
      versaoApp: "1.7.2",
      versaoDb: "V0073",
      dataVersaoDb: "2026-11-09",
      descricaoVersaoDb: "texto",
    });
    expect(r.dados.dataReferencia).toBe("2026-12-03");
    expect(r.dados.classificacoes.map((c) => c.codigo)).toEqual(["000001", "400001"]);
    expect(r.dados.classificacoes[0]?.tiposDfe).toEqual([
      { sigla: "NFS-e", descricao: "Nota Fiscal de Serviços" },
    ]);
    expect(r.dados.situacoes).toEqual([
      { codigo: "000", descricao: "Tributação integral", classificacoes: ["000001"] },
      { codigo: "400", descricao: "Isenção", classificacoes: ["400001"] },
    ]);
    expect(r.dados.ncms).toEqual([{ ncm: "22030000", descricao: "Bebidas" }]);
    expect(r.dados.nbs).toHaveLength(2);
    expect(r.dados.nbsPorClassificacao).toEqual({ "000001": ["101011100"] });
    for (const c of sim.chamadas) {
      expect(c.metodo).toBe("GET");
      expect(new URL(c.url).searchParams.get("data")).toBe("2026-12-03");
    }
  });

  it("só pede as NBS aplicáveis das classificações que citam NBS", async () => {
    const { leitor, sim } = montar(roteador());
    await leitor.tabelas("2026-12-03");
    const pedidas = sim.chamadas.filter((c) => c.url.includes("/nbs-aplicaveis"));
    expect(pedidas).toHaveLength(1);
    expect(new URL(pedidas[0]?.url ?? "").searchParams.get("cClassTrib")).toBe("000001");
  });

  it("motor fora do ar: devolve a falha e nenhuma tabela", async () => {
    const { leitor } = montar(roteador({ "/ncm/vigentes": () => resposta(503, "") }));
    const r = await leitor.tabelas("2026-12-03");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro.tipo).toBe("INDISPONIVEL");
  });

  it("falha numa NBS aplicável derruba a leitura inteira, sem tabela pela metade", async () => {
    const { leitor } = montar(roteador({ "/nbs-aplicaveis": () => resposta(503, "") }));
    const r = await leitor.tabelas("2026-12-03");
    expect(r.ok).toBe(false);
  });

  it("lê o percentual com ponto decimal, como o motor manda de verdade (0.0, 60.0)", async () => {
    const real = JSON.stringify([classe("000001", "NBS ou NCM"), classe("400001", "NCM")])
      .replace('"percentualReducaoCbs":0', '"percentualReducaoCbs":60.0')
      .replaceAll(/"percentualReducaoIbs(Uf|Mun)":0/g, '"percentualReducaoIbs$1":0.0');
    expect(real).toContain('"percentualReducaoCbs":60.0');
    const { leitor } = montar(
      roteador({ "/classificacoes-tributarias/cbs-ibs": () => resposta(200, real) }),
    );
    const r = await leitor.tabelas("2026-12-03");
    if (!r.ok) throw new Error(JSON.stringify(r.erro));
    expect(r.dados.classificacoes[0]).toMatchObject({
      percentualReducaoCbs: 60,
      percentualReducaoIbsUf: 0,
      percentualReducaoIbsMun: 0,
    });
  });

  it("resposta fora do contrato vira erro de contrato", async () => {
    const { leitor } = montar(
      roteador({ "/classificacoes-tributarias/cbs-ibs": () => resposta(200, { nao: "lista" }) }),
    );
    const r = await leitor.tabelas("2026-12-03");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro.tipo).toBe("CONTRATO");
  });

  it("versão que muda no meio da leitura não vale: o motor foi trocado", async () => {
    let leituras = 0;
    const sim = fetchSimulado(roteador());
    const trocada: typeof fetch = async (entrada, init) => {
      if (String(entrada) === `${PREFIXO}/versao` && (leituras += 1) > 1) {
        return new Response(JSON.stringify({ ...VERSAO_REGIME, versaoDb: "V0074" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return sim.fetch(entrada, init);
    };
    const { deps } = dependenciasDeTeste(trocada);
    const r = await criarLeitorDeDadosAbertos(CONFIG, deps).tabelas("2026-12-03");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro.codigo).toBe("VERSAO_MUDOU");
  });

  it("lê a versão sozinha", async () => {
    const { leitor } = montar(roteador());
    const r = await leitor.versao();
    expect(r).toEqual({
      ok: true,
      dados: {
        versaoApp: "1.7.2",
        versaoDb: "V0073",
        dataVersaoDb: "2026-11-09",
        descricaoVersaoDb: "texto",
      },
    });
  });
});
