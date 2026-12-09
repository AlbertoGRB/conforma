import { describe, expect, it } from "vitest";
import type { ErroMotor } from "@conforma/dominio/motor";
import { criarMotorReceita, lerConfig } from "../src/index.ts";
import {
  CONFIG,
  OBS_REGIME_OK,
  OBS_SIMPLES_OK,
  OPERACAO_REGIME,
  OPERACAO_SIMPLES,
  URL_REGIME,
  URL_SIMPLES,
  VERSAO_REGIME,
  dependenciasDeTeste,
  fetchSimulado,
  resposta,
  type Roteador,
} from "./apoio.ts";

function montar(rotear: Roteador, config = CONFIG) {
  const sim = fetchSimulado(rotear);
  const { deps, logs, esperas } = dependenciasDeTeste(sim.fetch);
  return { motor: criarMotorReceita(config, deps), sim, logs, esperas, deps };
}

function erroDe(r: { ok: boolean } & Record<string, unknown>): ErroMotor {
  if (r.ok) throw new Error("esperava erro");
  return r.erro as ErroMotor;
}

function esperar(ms: number) {
  return new Promise((ok) => setTimeout(ok, ms));
}

describe("leitura da resposta", () => {
  it("200 do regime regular vira Calculo, com dinheiro em texto e a versão do motor", async () => {
    const { motor } = montar(() => resposta(200, OBS_REGIME_OK));
    const r = await motor.calcularRegimeGeral(OPERACAO_REGIME);
    if (!r.ok) throw new Error(JSON.stringify(r.erro));
    expect(r.versao).toEqual({
      motor: "regime-regular",
      versaoApp: "1.7.2",
      versaoDb: "V0073",
      dataVersaoDb: "2026-11-09",
    });
    const item = r.dados.itens[0];
    expect(item?.estado).toBe("CALCULADO");
    expect(item?.cbs).toEqual({ aliquota: "0.90", aliquotaEfetiva: "0.90", valor: "56.76" });
    expect(item?.ibsUf?.valor).toBe("1.00");
    expect(r.dados.totais).toMatchObject({ baseCalculo: "1000.00", cbs: "56.76", ibs: "1.00" });
    expect(r.dados.totais.impostoSeletivo).toBe("0.00");
    expect(typeof r.dados.totais.cbs).toBe("string");
  });

  it("200 do Simples vira Calculo", async () => {
    const { motor } = montar(() => resposta(200, OBS_SIMPLES_OK));
    const r = await motor.calcularSimples(OPERACAO_SIMPLES);
    if (!r.ok) throw new Error(JSON.stringify(r.erro));
    expect(r.versao.motor).toBe("simples-nacional");
    expect(r.dados.itens[0]?.cbs?.valor).toBe("26.12");
    expect(r.dados.totais).toMatchObject({ baseCalculo: "950.00", ibs: "11.88", cbs: "26.12" });
  });

  it("422 do regime regular vira NEGOCIO com código e detalhe", async () => {
    const corpo = {
      detail: "O cálculo contém 1 erro(s).",
      status: 422,
      errors: [
        {
          type: "x",
          title: "Tipo de documento fiscal não encontrado",
          code: "REG-028",
          pointer: "#/itens/-1/tpDoc",
          detail:
            "Tipo de documento fiscal (tpDoc) de código 55 não encontrado ou fora de vigência",
        },
      ],
    };
    const { motor, sim } = montar(() => resposta(422, corpo, "application/problem+json"));
    const e = erroDe(await motor.calcularRegimeGeral(OPERACAO_REGIME));
    expect(e).toMatchObject({ tipo: "NEGOCIO", codigo: "REG-028", campo: "tpDoc" });
    expect(e.mensagem).toContain("fora de vigência");
    expect(sim.chamadas).toHaveLength(1);
  });

  it("422 com vários erros traz todos em erros, sem sufixo, e erro é o primeiro", async () => {
    const corpo = {
      status: 422,
      errors: [
        { code: "VAL-001", pointer: "#/itens/0/vProd", detail: "Valor do produto inválido." },
        { code: "VAL-002", pointer: "#/itens/1/NCM", detail: "NCM não informado." },
        { code: "VAL-003", detail: "Data do fato gerador fora de vigência." },
      ],
    };
    const { motor } = montar(() => resposta(422, corpo, "application/problem+json"));
    const r = await motor.calcularRegimeGeral(OPERACAO_REGIME);
    if (r.ok) throw new Error("esperava erro");
    expect(r.erros.map((e) => e.codigo)).toEqual(["VAL-001", "VAL-002", "VAL-003"]);
    expect(r.erros.map((e) => e.mensagem)).toEqual([
      "Valor do produto inválido.",
      "NCM não informado.",
      "Data do fato gerador fora de vigência.",
    ]);
    expect(r.erro).toEqual(r.erros[0]);
    expect(r.erro.mensagem).not.toContain("mais");
  });

  it("falha sem lista do motor traz erros com um único elemento", async () => {
    const { motor } = montar(() => new Error("rede caiu"));
    const r = await motor.calcularRegimeGeral(OPERACAO_REGIME);
    if (r.ok) throw new Error("esperava erro");
    expect(r.erros).toEqual([r.erro]);
  });

  it("422 do Simples (VSN-019) vira erro", async () => {
    const corpo = {
      status: 422,
      errors: [
        {
          title: "Operação fora do escopo",
          code: "VSN-019",
          pointer: "#/CRT",
          detail: "MEI (CRT=4) está fora do escopo.",
        },
      ],
    };
    const { motor } = montar(() => resposta(422, corpo, "application/problem+json"));
    const e = erroDe(await motor.calcularSimples({ ...OPERACAO_SIMPLES, CRT: "4" }));
    expect(e).toMatchObject({ tipo: "NEGOCIO", codigo: "VSN-019", campo: "CRT" });
  });

  it("item NAO_CALCULADO com motivoEstado vira erro no item", async () => {
    const corpo = {
      oper: { data: "2027-03-15", tpDoc: "55", CRT: "1" },
      objetos: [
        {
          nObj: 1,
          estadoItem: "NAO_CALCULADO",
          motivoEstado: { codigo: "CATIVSN_DESCONHECIDO", descricao: "atividade não existe" },
          tribCalc: { vRBSNitem: "950.00", tpRBSN: 1, tpRBSNDescricao: "Receita bruta - interna" },
        },
      ],
      total: { vRBSNtot: "950.00" },
    };
    const { motor } = montar(() => resposta(200, corpo));
    const r = await motor.calcularSimples(OPERACAO_SIMPLES);
    if (!r.ok) throw new Error(JSON.stringify(r.erro));
    expect(r.dados.itens[0]).toMatchObject({
      numero: 1,
      estado: "NAO_CALCULADO",
      erros: [{ tipo: "NEGOCIO", codigo: "CATIVSN_DESCONHECIDO", item: 1 }],
    });
    expect(r.dados.totais).toMatchObject({
      baseCalculo: null,
      ibs: null,
      cbs: null,
      impostoSeletivo: null,
    });
  });

  it("Simples CALCULADO só com CBS (CRT 2): IBS do total é nulo, não 0.00", async () => {
    const corpo = JSON.parse(OBS_SIMPLES_OK) as SimplesJson;
    delete corpo.objetos[0]?.tribCalc?.pIBSSN;
    delete corpo.objetos[0]?.tribCalc?.vIBSSN;
    delete corpo.total?.vIBSSNtot;
    const { motor } = montar(() => resposta(200, corpo));
    const r = await motor.calcularSimples(OPERACAO_SIMPLES);
    if (!r.ok) throw new Error(JSON.stringify(r.erro));
    expect(r.dados.itens[0]?.ibs).toBeUndefined();
    expect(r.dados.totais).toMatchObject({ baseCalculo: "950.00", ibs: null, cbs: "26.12" });
  });

  it("erros do item em INCONSISTENCIA_ENTRADA chegam com código e ponteiro", async () => {
    const corpo = {
      objetos: [
        {
          nObj: 1,
          estadoItem: "INCONSISTENCIA_ENTRADA",
          erros: [
            {
              type: "x",
              title: "NCM não vinculada",
              code: "REG-011",
              pointer: "#/itens/0/ncm",
              detail: "NCM 84713012 não vinculada",
            },
          ],
        },
      ],
    };
    const { motor } = montar(() => resposta(200, corpo));
    const r = await motor.calcularRegimeGeral(OPERACAO_REGIME);
    if (!r.ok) throw new Error(JSON.stringify(r.erro));
    expect(r.dados.itens[0]?.erros).toEqual([
      {
        tipo: "NEGOCIO",
        codigo: "REG-011",
        mensagem: "NCM 84713012 não vinculada",
        item: 1,
        campo: "ncm",
      },
    ]);
    expect(r.dados.totais.baseCalculo).toBe("0.00");
  });

  it("estado desconhecido vira CONTRATO", async () => {
    const corpo = { objetos: [{ nObj: 1, estadoItem: "ESTADO_NOVO_DA_RELEASE" }] };
    const { motor } = montar(() => resposta(200, corpo));
    const e = erroDe(await motor.calcularRegimeGeral(OPERACAO_REGIME));
    expect(e.tipo).toBe("CONTRATO");
    expect(e.mensagem).toContain("estadoItem");
  });

  it("campo obrigatório sumido vira CONTRATO", async () => {
    const corpo = { objetos: [{ estadoItem: "CALCULADO" }] };
    const { motor } = montar(() => resposta(200, corpo));
    const e = erroDe(await motor.calcularRegimeGeral(OPERACAO_REGIME));
    expect(e.tipo).toBe("CONTRATO");
  });

  it("campo novo no erro do item vira CONTRATO", async () => {
    const corpo = {
      objetos: [
        {
          nObj: 1,
          estadoItem: "INCONSISTENCIA_ENTRADA",
          erros: [{ code: "REG-001", title: "t", novo: 1 }],
        },
      ],
    };
    const { motor } = montar(() => resposta(200, corpo));
    expect(erroDe(await motor.calcularRegimeGeral(OPERACAO_REGIME)).tipo).toBe("CONTRATO");
  });

  it("corpo que não é JSON vira CONTRATO", async () => {
    const { motor } = montar(() => resposta(200, "<html>proxy</html>", "text/html"));
    expect(erroDe(await motor.calcularRegimeGeral(OPERACAO_REGIME)).tipo).toBe("CONTRATO");
  });
});

type SimplesJson = {
  objetos: { tribCalc?: Record<string, unknown> }[];
  total?: Record<string, unknown>;
};

describe("Simples: campo ausente nunca vira 0.00", () => {
  const cenarios: { nome: string; mexer: (c: SimplesJson) => void }[] = [
    { nome: "item CALCULADO sem vBC", mexer: (c) => delete c.objetos[0]?.tribCalc?.vBC },
    { nome: "item CALCULADO sem pCBSSN", mexer: (c) => delete c.objetos[0]?.tribCalc?.pCBSSN },
    { nome: "item CALCULADO sem vCBSSN", mexer: (c) => delete c.objetos[0]?.tribCalc?.vCBSSN },
    { nome: "item com IBS sem pIBSSN", mexer: (c) => delete c.objetos[0]?.tribCalc?.pIBSSN },
    { nome: "item com IBS sem vIBSSN", mexer: (c) => delete c.objetos[0]?.tribCalc?.vIBSSN },
    { nome: "item com vBC e total sem vBC", mexer: (c) => delete c.total?.vBC },
    { nome: "item com CBS e total sem vCBSSNtot", mexer: (c) => delete c.total?.vCBSSNtot },
    { nome: "item com IBS e total sem vIBSSNtot", mexer: (c) => delete c.total?.vIBSSNtot },
    { nome: "item com IS e total sem totalIs", mexer: (c) => delete c.total?.totalIs },
  ];

  for (const { nome, mexer } of cenarios) {
    it(`${nome} vira CONTRATO`, async () => {
      const corpo = JSON.parse(OBS_SIMPLES_OK) as SimplesJson;
      mexer(corpo);
      const { motor } = montar(() => resposta(200, corpo));
      const e = erroDe(await motor.calcularSimples(OPERACAO_SIMPLES));
      expect(e.tipo).toBe("CONTRATO");
      expect(e.codigo).toBe("RESPOSTA_FORA_DO_CONTRATO");
    });
  }

  it("a resposta completa continua passando", async () => {
    const { motor } = montar(() => resposta(200, OBS_SIMPLES_OK));
    expect((await motor.calcularSimples(OPERACAO_SIMPLES)).ok).toBe(true);
  });
});

describe("falhas de transporte", () => {
  it("503 duas vezes e depois 200 dá sucesso, com espera de 200 ms e 800 ms", async () => {
    const { motor, sim, esperas } = montar((_c, i) =>
      i < 2 ? resposta(503, "indisponível", "text/plain") : resposta(200, OBS_REGIME_OK),
    );
    const r = await motor.calcularRegimeGeral(OPERACAO_REGIME);
    expect(r.ok).toBe(true);
    expect(sim.chamadas).toHaveLength(3);
    expect(esperas).toEqual([200, 800]);
  });

  it("três 503 dão INDISPONIVEL, nunca sucesso vazio", async () => {
    const { motor, sim } = montar(() => resposta(503, "x", "text/plain"));
    const e = erroDe(await motor.calcularRegimeGeral(OPERACAO_REGIME));
    expect(e).toMatchObject({ tipo: "INDISPONIVEL" });
    expect(sim.chamadas).toHaveLength(3);
  });

  it("motor parado (falha de rede) tenta de novo duas vezes e dá INDISPONIVEL", async () => {
    const { motor, sim } = montar(() => new TypeError("fetch failed"));
    const e = erroDe(await motor.calcularSimples(OPERACAO_SIMPLES));
    expect(e).toMatchObject({ tipo: "INDISPONIVEL", codigo: "MOTOR_INDISPONIVEL" });
    expect(sim.chamadas).toHaveLength(3);
  });

  it("timeout dá INDISPONIVEL", async () => {
    const lento: typeof fetch = (_url, init) =>
      new Promise((_ok, falha) => {
        init?.signal?.addEventListener("abort", () => falha(init.signal?.reason));
      });
    const { deps } = dependenciasDeTeste(lento);
    const motor = criarMotorReceita({ ...CONFIG, timeoutMs: 30 }, deps);
    const e = erroDe(await motor.calcularRegimeGeral(OPERACAO_REGIME));
    expect(e).toMatchObject({ tipo: "INDISPONIVEL", codigo: "MOTOR_TIMEOUT" });
  });

  it("400 dá ENTRADA_INVALIDA sem nova tentativa", async () => {
    const { motor, sim } = montar(() =>
      resposta(
        400,
        { title: "Campo inválido", detail: "Tipo de documento deve ser 55 ou 65" },
        "application/problem+json",
      ),
    );
    const e = erroDe(
      await motor.baseNfe({
        anoFatoGerador: 2026,
        tipoDocumento: 99,
        natureza: "bem",
        vProd: "100",
      }),
    );
    expect(e.tipo).toBe("ENTRADA_INVALIDA");
    expect(sim.chamadas).toHaveLength(1);
  });

  it("5xx fora de 502, 503 e 504 não é repetido e vira CONTRATO", async () => {
    for (const status of [500, 501, 507, 599]) {
      const { motor, sim } = montar(() => resposta(status, "erro", "text/plain"));
      expect(erroDe(await motor.calcularRegimeGeral(OPERACAO_REGIME)).tipo, `${status}`).toBe(
        "CONTRATO",
      );
      expect(sim.chamadas, `${status}`).toHaveLength(1);
    }
  });

  it("502, 503 e 504 são repetidos e, esgotadas as tentativas, viram INDISPONIVEL", async () => {
    for (const status of [502, 503, 504]) {
      const { motor, sim } = montar(() => resposta(status, "x", "text/plain"));
      expect(erroDe(await motor.calcularSimples(OPERACAO_SIMPLES)).tipo, `${status}`).toBe(
        "INDISPONIVEL",
      );
      expect(sim.chamadas, `${status}`).toHaveLength(3);
    }
  });

  it("404 nas rotas POST de cálculo e de base vira CONTRATO, não NEGOCIO", async () => {
    const { motor, sim } = montar(() => resposta(404, { title: "Rota não existe" }));
    const respostas = [
      await motor.calcularRegimeGeral(OPERACAO_REGIME),
      await motor.calcularSimples(OPERACAO_SIMPLES),
      await motor.baseNfe({ anoFatoGerador: 2026, tipoDocumento: 55, natureza: "bem" }),
      await motor.baseNfse({ anoFatoGerador: 2026, opSimpNac: 1, situacao: "comum" }),
      await motor.validarXml("<a/>", "nfe", "nota"),
      await motor.validarIndicadorNfse({
        cIndOp: "1",
        cClassTrib: "1",
        nbs: "1",
        data: "2026-11-10",
      }),
    ];
    for (const r of respostas) {
      expect(erroDe(r).tipo).toBe("CONTRATO");
    }
    expect(sim.chamadas).toHaveLength(respostas.length);
  });

  it("404 nas consultas NFS-e continua NEGOCIO/NAO_ENCONTRADO", async () => {
    const { motor } = montar(() => resposta(404, { title: "Indicador inexistente" }));
    const consultas = [
      await motor.localDaOperacaoNfse("000000", "2026-11-10"),
      await motor.indicadoresNfse("115013000", "2026-11-10"),
      await motor.classificacoesNfse("101011100", "2026-11-10"),
    ];
    for (const r of consultas) {
      expect(erroDe(r)).toMatchObject({ tipo: "NEGOCIO", codigo: "NAO_ENCONTRADO" });
    }
  });
});

describe("limites", () => {
  it("o limite de concorrência segura a nona chamada", async () => {
    let emVoo = 0;
    let maximo = 0;
    const liberar: (() => void)[] = [];
    const { motor, sim } = montar(
      () =>
        new Promise((ok) => {
          emVoo++;
          maximo = Math.max(maximo, emVoo);
          liberar.push(() => {
            emVoo--;
            ok(resposta(200, OBS_REGIME_OK));
          });
        }),
    );
    await motor.versao("regime-regular");
    const todas = Array.from({ length: 9 }, () => motor.calcularRegimeGeral(OPERACAO_REGIME));
    await esperar(20);
    expect(sim.chamadas).toHaveLength(8);
    liberar.shift()?.();
    await esperar(20);
    expect(sim.chamadas).toHaveLength(9);
    while (liberar.length > 0) liberar.shift()?.();
    const rs = await Promise.all(todas);
    expect(rs.every((r) => r.ok)).toBe(true);
    expect(maximo).toBe(8);
  });

  it("XML acima de 5 MB é recusado sem chamar o motor", async () => {
    const { motor, sim } = montar(() => resposta(200, "true"));
    const xml = "<a>" + "x".repeat(5 * 1024 * 1024) + "</a>";
    const e = erroDe(await motor.validarXml(xml, "nfe", "nota"));
    expect(e).toMatchObject({ tipo: "ENTRADA_INVALIDA", codigo: "XML_ACIMA_DO_LIMITE" });
    expect(sim.chamadas).toHaveLength(0);
  });

  it("991 itens são recusados sem chamar o motor, 990 passam", async () => {
    const { motor, sim } = montar(() => resposta(200, OBS_REGIME_OK));
    const item = OPERACAO_REGIME.itens[0]!;
    const com = (n: number) => ({
      ...OPERACAO_REGIME,
      itens: Array.from({ length: n }, () => item),
    });
    const e = erroDe(await motor.calcularRegimeGeral(com(991)));
    expect(e).toMatchObject({ tipo: "ENTRADA_INVALIDA", codigo: "ITENS_ACIMA_DO_LIMITE" });
    expect(sim.chamadas).toHaveLength(0);
    await motor.calcularRegimeGeral(com(990));
    expect(sim.chamadas).toHaveLength(1);
    const s = OPERACAO_SIMPLES.itens[0]!;
    const eSimples = erroDe(
      await motor.calcularSimples({
        ...OPERACAO_SIMPLES,
        itens: Array.from({ length: 991 }, () => s),
      }),
    );
    expect(eSimples.codigo).toBe("ITENS_ACIMA_DO_LIMITE");
  });
});

describe("versão", () => {
  it("fica em cache por 60 s e é relida depois disso", async () => {
    let agora = 0;
    const sim = fetchSimulado(() => resposta(200, OBS_REGIME_OK));
    let leituras = 0;
    const contador: typeof fetch = (url, init) => {
      if (String(url).endsWith("/dados-abertos/versao")) leituras++;
      return sim.fetch(url, init);
    };
    const { deps } = dependenciasDeTeste(contador, { agora: () => agora });
    const motor = criarMotorReceita(CONFIG, deps);
    await motor.versao("regime-regular");
    await motor.versao("regime-regular");
    expect(leituras).toBe(1);
    agora = 59_000;
    await motor.versao("regime-regular");
    expect(leituras).toBe(1);
    agora = 61_000;
    await motor.versao("regime-regular");
    expect(leituras).toBe(2);
  });

  it("é relida depois de erro de conexão", async () => {
    let leituras = 0;
    let derrubar = false;
    const sim = fetchSimulado(() => {
      if (derrubar) return new TypeError("fetch failed");
      return resposta(200, OBS_REGIME_OK);
    });
    const contador: typeof fetch = (url, init) => {
      if (String(url).endsWith("/dados-abertos/versao")) leituras++;
      return sim.fetch(url, init);
    };
    const { deps } = dependenciasDeTeste(contador);
    const motor = criarMotorReceita(CONFIG, deps);
    await motor.versao("regime-regular");
    expect(leituras).toBe(1);
    derrubar = true;
    await motor.calcularRegimeGeral(OPERACAO_REGIME);
    derrubar = false;
    await motor.versao("regime-regular");
    expect(leituras).toBe(2);
  });

  describe("deploy do motor com o cache velho", () => {
    const NOVA = { ...VERSAO_REGIME, versaoApp: "1.8.0", versaoDb: "V0080" };

    function cenario(versaoDepois: typeof VERSAO_REGIME) {
      let agora = 0;
      let depois = false;
      let leituras = 0;
      const calculos: string[] = [];
      const sim = fetchSimulado((c) => {
        calculos.push(depois ? "nova" : "velha");
        void c;
        return resposta(200, OBS_REGIME_OK);
      });
      const roteado: typeof fetch = (url, init) => {
        if (String(url).endsWith("/dados-abertos/versao")) {
          leituras++;
          if (depois) {
            return Promise.resolve(new Response(JSON.stringify(versaoDepois), { status: 200 }));
          }
        }
        return sim.fetch(url, init);
      };
      const { deps } = dependenciasDeTeste(roteado, { agora: () => agora });
      return {
        motor: criarMotorReceita(CONFIG, deps),
        calculos,
        leituras: () => leituras,
        avancar: (ms: number) => (agora += ms),
        implantar: () => (depois = true),
      };
    }

    it("cache velho e versão mudou: repete a chamada uma vez e devolve a versão nova", async () => {
      const c = cenario(NOVA);
      await c.motor.versao("regime-regular");
      c.avancar(30_000);
      c.implantar();
      const r = await c.motor.calcularRegimeGeral(OPERACAO_REGIME);
      if (!r.ok) throw new Error(JSON.stringify(r.erro));
      expect(r.versao.versaoApp).toBe("1.8.0");
      expect(r.versao.versaoDb).toBe("V0080");
      expect(c.calculos).toEqual(["nova", "nova"]);
      expect(c.leituras()).toBe(2);
    });

    it("cache velho e versão igual: relê a versão e não repete a chamada", async () => {
      const c = cenario(VERSAO_REGIME);
      await c.motor.versao("regime-regular");
      c.avancar(30_000);
      c.implantar();
      const r = await c.motor.calcularRegimeGeral(OPERACAO_REGIME);
      expect(r.ok && r.versao.versaoApp).toBe("1.7.2");
      expect(c.calculos).toHaveLength(1);
      expect(c.leituras()).toBe(2);
    });

    it("cache recente: não relê a versão depois da chamada", async () => {
      const c = cenario(NOVA);
      await c.motor.versao("regime-regular");
      c.avancar(1_000);
      c.implantar();
      const r = await c.motor.calcularRegimeGeral(OPERACAO_REGIME);
      expect(r.ok && r.versao.versaoApp).toBe("1.7.2");
      expect(c.calculos).toHaveLength(1);
      expect(c.leituras()).toBe(1);
    });

    it("cache velho e a releitura falha: não devolve resultado com versão não conferida", async () => {
      let agora = 0;
      let derrubar = false;
      const sim = fetchSimulado(() => resposta(200, OBS_REGIME_OK));
      const roteado: typeof fetch = (url, init) =>
        derrubar && String(url).endsWith("/dados-abertos/versao")
          ? Promise.resolve(new Response("{}", { status: 200 }))
          : sim.fetch(url, init);
      const { deps } = dependenciasDeTeste(roteado, { agora: () => agora });
      const motor = criarMotorReceita(CONFIG, deps);
      await motor.versao("regime-regular");
      agora = 30_000;
      derrubar = true;
      expect(erroDe(await motor.calcularRegimeGeral(OPERACAO_REGIME)).tipo).toBe("CONTRATO");
    });
  });

  it("versão ilegível devolve o erro, não uma versão inventada", async () => {
    const sim = fetchSimulado(() => resposta(200, OBS_REGIME_OK));
    const quebrado: typeof fetch = (url, init) =>
      String(url).endsWith("/dados-abertos/versao")
        ? Promise.resolve(new Response('{"versaoApp":"1.7.2"}', { status: 200 }))
        : sim.fetch(url, init);
    const { deps } = dependenciasDeTeste(quebrado);
    const motor = criarMotorReceita(CONFIG, deps);
    expect(erroDe(await motor.versao("regime-regular")).tipo).toBe("CONTRATO");
    expect(erroDe(await motor.calcularRegimeGeral(OPERACAO_REGIME)).tipo).toBe("CONTRATO");
  });
});

describe("configuração", () => {
  it("não sobe sem as URLs dos motores", () => {
    expect(() => lerConfig({})).toThrow(/MOTOR_REGIME_URL/);
    expect(() => lerConfig({ MOTOR_REGIME_URL: URL_REGIME })).toThrow(/MOTOR_SIMPLES_URL/);
  });

  it("usa 10000 ms e 8 chamadas por padrão", () => {
    const c = lerConfig({ MOTOR_REGIME_URL: URL_REGIME, MOTOR_SIMPLES_URL: URL_SIMPLES });
    expect(c).toMatchObject({ timeoutMs: 10_000, concorrencia: 8 });
  });

  it("lê timeout e concorrência do ambiente e recusa valor inválido", () => {
    const base = { MOTOR_REGIME_URL: URL_REGIME, MOTOR_SIMPLES_URL: URL_SIMPLES };
    expect(lerConfig({ ...base, MOTOR_TIMEOUT_MS: "2500", MOTOR_CONCORRENCIA: "4" })).toMatchObject(
      {
        timeoutMs: 2500,
        concorrencia: 4,
      },
    );
    expect(() => lerConfig({ ...base, MOTOR_TIMEOUT_MS: "abc" })).toThrow(/MOTOR_TIMEOUT_MS/);
    expect(() => lerConfig({ ...base, MOTOR_CONCORRENCIA: "0" })).toThrow(/MOTOR_CONCORRENCIA/);
  });

  it("recusa URL com caminho: só a origem", () => {
    expect(() =>
      lerConfig({ MOTOR_REGIME_URL: `${URL_REGIME}/api`, MOTOR_SIMPLES_URL: URL_SIMPLES }),
    ).toThrow(/origem/);
  });
});
