import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { criarMotorReceita } from "../src/index.ts";
import { CONFIG, dependenciasDeTeste, fetchSimulado, resposta } from "./apoio.ts";

const sonda = JSON.parse(readFileSync(new URL("./sonda-log.json", import.meta.url), "utf8")) as {
  cpf: string;
  cpfSemMascara: string;
  xml: string;
  respostaDoMotor: string;
  cpfLetras: string;
  resposta422Gravada: Record<string, unknown>;
};

function contemCpf(texto: string) {
  return texto.includes(sonda.cpf) || texto.includes(sonda.cpfSemMascara);
}

describe("sonda de log", () => {
  it("422 gravado com o valor recusado no detail: sem valor, sem aspas, sem corpo cru", async () => {
    const sim = fetchSimulado(() =>
      resposta(422, sonda.resposta422Gravada, "application/problem+json"),
    );
    const { deps, logs } = dependenciasDeTeste(sim.fetch);
    const motor = criarMotorReceita(CONFIG, deps);
    const r = await motor.validarXml(sonda.xml, "nfe", "nota");
    if (!r.ok) throw new Error(JSON.stringify(r.erro));
    const mensagem = r.dados.erros[0]?.mensagem ?? "";
    expect(mensagem).toContain("linha 31, coluna 44");
    expect(mensagem).toContain("cvc-pattern-valid");
    expect(mensagem).not.toContain(sonda.cpfLetras);
    expect(mensagem).not.toMatch(/['"]/);
    const saidas = JSON.stringify(r) + logs.join("|");
    expect(saidas).not.toContain(sonda.cpfLetras);
    expect(saidas).not.toContain("facet-valid");
  });

  it("o CPF do XML nunca sai no log nem no erro devolvido", async () => {
    const saidas: string[] = [];
    const espioes = (["log", "info", "warn", "error", "debug"] as const).map((nivel) =>
      vi.spyOn(console, nivel).mockImplementation((...args: unknown[]) => {
        saidas.push(args.map(String).join(" "));
      }),
    );
    const escrita = vi
      .spyOn(process.stderr, "write")
      .mockImplementation((dado: string | Uint8Array) => {
        saidas.push(String(dado));
        return true;
      });
    try {
      const corpo422 = {
        detail: sonda.respostaDoMotor,
        status: 422,
        title: "Erro de validação de XML",
      };
      const sim = fetchSimulado(() => resposta(422, corpo422, "application/problem+json"));
      const { deps, logs } = dependenciasDeTeste(sim.fetch);
      const motor = criarMotorReceita(CONFIG, deps);
      const r = await motor.validarXml(sonda.xml, "nfe", "nota");

      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.dados.valido).toBe(false);
        expect(r.dados.erros).toHaveLength(1);
        expect(contemCpf(JSON.stringify(r.dados.erros))).toBe(false);
        expect(r.dados.erros[0]?.mensagem).toContain("linha 12, coluna 7");
      }
      expect(logs.length).toBeGreaterThan(0);
      expect(contemCpf(logs.join("\n"))).toBe(false);
      expect(contemCpf(saidas.join("\n"))).toBe(false);
      expect(logs.join("\n")).not.toContain("<NFe");
      // O log leva motor, rota, status, duração, código e idRequisicao.
      const linha = JSON.parse(logs[0] ?? "{}") as Record<string, unknown>;
      expect(Object.keys(linha).sort()).toEqual(
        ["codigo", "duracaoMs", "idRequisicao", "motor", "rota", "status"].sort(),
      );
    } finally {
      for (const e of espioes) e.mockRestore();
      escrita.mockRestore();
    }
  });

  it("falha de rede e erro 400 também não levam o corpo para o log", async () => {
    for (const rotear of [
      () => new TypeError(`fetch failed ${sonda.cpf}`),
      () => resposta(400, { detail: `valor ${sonda.cpf} recusado` }, "application/problem+json"),
      () => resposta(503, sonda.xml, "text/plain"),
    ]) {
      const sim = fetchSimulado(rotear);
      const { deps, logs } = dependenciasDeTeste(sim.fetch);
      const motor = criarMotorReceita(CONFIG, deps);
      const r = await motor.validarXml(sonda.xml, "nfe", "nota");
      expect(contemCpf(logs.join("\n"))).toBe(false);
      expect(contemCpf(JSON.stringify(r))).toBe(false);
    }
  });
});
