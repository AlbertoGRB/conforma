import { describe, expect, it } from "vitest";
import { criarMotorReceita } from "../src/index.ts";
import { somarDecimais } from "../src/mapeamento.ts";
import { CONFIG, dependenciasDeTeste, fetchSimulado, resposta } from "./apoio.ts";

// 9007199254740993.01 não existe em double: se passar por number, o valor muda.
const GRANDE = "9007199254740993.01";

describe("dinheiro sem number", () => {
  it("na ida: o texto sai no JSON como número exato, sem arredondar", async () => {
    const sim = fetchSimulado(() =>
      resposta(200, '{"baseRG":1.00,"baseIS":1.00,"baseSN":1.00,"avisos":[]}'),
    );
    const { deps } = dependenciasDeTeste(sim.fetch);
    const motor = criarMotorReceita(CONFIG, deps);
    await motor.baseNfe({
      anoFatoGerador: 2026,
      tipoDocumento: 55,
      natureza: "bem",
      vProd: GRANDE,
      vIS: "0",
    });
    const corpo = sim.chamadas[0]?.corpo ?? "";
    expect(corpo).toContain(`"vProd":${GRANDE}`);
    expect(corpo).toContain('"vIS":0');
    expect(corpo).toContain('"tipoDocumento":55');
  });

  it("na volta: número do motor vira texto sem perder casa", async () => {
    const sim = fetchSimulado(() =>
      resposta(200, `{"avisos":[],"baseIS":${GRANDE},"baseRG":${GRANDE},"baseSN":1000.10}`),
    );
    const { deps } = dependenciasDeTeste(sim.fetch);
    const motor = criarMotorReceita(CONFIG, deps);
    const r = await motor.baseNfe({
      anoFatoGerador: 2026,
      tipoDocumento: 55,
      natureza: "bem",
      vProd: "1",
    });
    if (!r.ok) throw new Error(JSON.stringify(r.erro));
    expect(r.dados.base).toBe(GRANDE);
    expect(JSON.stringify(r.dados.bruto)).toContain('"baseSN":"1000.10"');
  });

  it("base da NFS-e aceita nulo do motor sem inventar zero", async () => {
    const sim = fetchSimulado(() =>
      resposta(200, '{"avisos":[],"baseRG":980.00,"baseSN":null,"erros":[]}'),
    );
    const { deps } = dependenciasDeTeste(sim.fetch);
    const motor = criarMotorReceita(CONFIG, deps);
    const r = await motor.baseNfse({
      anoFatoGerador: 2026,
      opSimpNac: 1,
      situacao: "comum",
      vServ: "1000.00",
    });
    if (!r.ok) throw new Error(JSON.stringify(r.erro));
    expect(r.dados).toMatchObject({ baseRegimeGeral: "980.00", baseSimples: null, avisos: [] });
  });

  it("erro dentro do 200 da base da NFS-e chega ao chamador", async () => {
    const sim = fetchSimulado(() =>
      resposta(
        200,
        '{"avisos":[],"baseRG":980.00,"baseSN":null,"erros":[{"codigo":"EXXX-REGAP","mensagem":"Campo obrigatório"}]}',
      ),
    );
    const { deps } = dependenciasDeTeste(sim.fetch);
    const motor = criarMotorReceita(CONFIG, deps);
    const r = await motor.baseNfse({
      anoFatoGerador: 2026,
      opSimpNac: 3,
      situacao: "comum",
      vServ: "1000.00",
    });
    expect(r).toMatchObject({ ok: false, erro: { tipo: "NEGOCIO", codigo: "EXXX-REGAP" } });
  });

  it("valor monetário que não é decimal exato é recusado antes do envio", async () => {
    const sim = fetchSimulado(() => resposta(200, "{}"));
    const { deps } = dependenciasDeTeste(sim.fetch);
    const motor = criarMotorReceita(CONFIG, deps);
    for (const ruim of ["1e3", "abc", "1,5", '1}],"x":[1', 12.5 as unknown as string]) {
      const r = await motor.baseNfe({
        anoFatoGerador: 2026,
        tipoDocumento: 55,
        natureza: "bem",
        vProd: ruim,
      });
      expect(r).toMatchObject({ ok: false, erro: { tipo: "ENTRADA_INVALIDA" } });
    }
    expect(sim.chamadas).toHaveLength(0);
  });
});

describe("somarDecimais", () => {
  it.each([
    ["0.10", "0.00", "0.10"],
    ["1.00", "0.50", "1.50"],
    ["0.1", "0.20", "0.30"],
    ["10", "0.05", "10.05"],
    ["9007199254740993.01", "0.01", "9007199254740993.02"],
    ["0.95", "0.05", "1.00"],
    ["-1.50", "0.25", "-1.25"],
    ["0.0000", "0.0000", "0.0000"],
  ])("%s + %s = %s", (a, b, esperado) => {
    expect(somarDecimais(a, b)).toBe(esperado);
  });
});
