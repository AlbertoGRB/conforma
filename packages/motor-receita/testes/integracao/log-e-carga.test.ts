import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { OperacaoRegimeGeral } from "@conforma/dominio/motor";
import { criarMotorReceita } from "../../src/index.ts";
import { config, motor } from "./apoio.ts";
import sonda from "../sonda-log.json" with { type: "json" };

describe("CPF fictício fora do log", () => {
  it("o XML com CPF mal formado vai ao motor e o CPF não volta em erro nem em log do adaptador", async () => {
    const linhas: string[] = [];
    const m = criarMotorReceita(config, {
      fetch: (a, b) => fetch(a, b),
      espera: (ms) => new Promise((ok) => setTimeout(ok, ms)),
      agora: () => Date.now(),
      registrar: (l) => linhas.push(JSON.stringify(l)),
    });
    const espiao = vi.spyOn(console, "log").mockImplementation((...a: unknown[]) => {
      linhas.push(a.map(String).join(" "));
    });
    try {
      const r = await m.validarXml(sonda.xml, "nfe", "nota");
      expect(r.ok).toBe(true);
      expect(JSON.stringify(r)).not.toContain(sonda.cpf);
      expect(JSON.stringify(r)).not.toContain(sonda.cpfSemMascara);
      expect(linhas.length).toBeGreaterThan(0);
      expect(linhas.join("\n")).not.toContain(sonda.cpfSemMascara);
    } finally {
      espiao.mockRestore();
    }
  });

  // No CI os motores sobem em container com o logger de XML desligado; MOTOR_LOGS aponta para os arquivos de log.
  it.skipIf(!process.env.MOTOR_LOGS)("o CPF não aparece no log de nenhum motor", () => {
    for (const arquivo of (process.env.MOTOR_LOGS ?? "").split(",").filter(Boolean)) {
      expect(existsSync(arquivo), arquivo).toBe(true);
      const log = readFileSync(arquivo, "utf8");
      expect(log).not.toContain(sonda.cpfSemMascara);
      expect(log).not.toContain(sonda.cpf);
    }
  });
});

function operacaoDe5Itens(n: number): OperacaoRegimeGeral {
  return {
    id: `carga-${n}`,
    versao: "1.0.0",
    dhFatoGerador: "2026-11-10T10:00:00-03:00",
    municipio: 3550308,
    uf: "SP",
    tpDoc: 55,
    itens: Array.from({ length: 5 }, (_, i) => ({
      numero: i + 1,
      ncm: "84713012",
      cst: "000",
      cClassTrib: "000001",
      baseCalculo: `${100 + i}.00`,
      quantidade: "1",
      unidade: "UN",
    })),
  };
}

describe("aquecimento e carga", () => {
  it("aquecer() resolve e deixa a versão em cache dos dois motores", async () => {
    await motor.aquecer();
    const regime = await motor.versao("regime-regular");
    const simples = await motor.versao("simples-nacional");
    expect(regime.ok && simples.ok).toBe(true);
    expect(regime.ok && regime.duracaoMs).toBe(0);
  });

  it("1.000 operações de 5 itens passam em menos de 60 s, com 8 chamadas simultâneas", async () => {
    expect(config.concorrencia).toBe(8);
    const inicio = performance.now();
    const respostas = await Promise.all(
      Array.from({ length: 1000 }, (_, n) => motor.calcularRegimeGeral(operacaoDe5Itens(n))),
    );
    const segundos = (performance.now() - inicio) / 1000;
    console.info(`carga: 1000 operações em ${segundos.toFixed(1)} s`);
    expect(respostas.every((r) => r.ok && r.dados.itens.length === 5)).toBe(true);
    expect(segundos).toBeLessThan(60);
  });
});
