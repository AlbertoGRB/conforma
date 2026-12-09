import { describe, expect, it } from "vitest";
import { analiseComPendencia } from "@/features/nota/model/fixtures";
import { causaTotalNaoFecha, dadosDaNotaExemplo } from "@/features/aviso/model/fixtures";
import { enderecoDaNota, enderecoDoAviso, enderecoDosRelatorios } from "./enderecos";

describe("endereços entre telas", () => {
  it("nota", () => expect(enderecoDaNota("n1")).toBe("/notas/n1"));
  it("avisar sem filtro, com causas repetidas e com nota", () => {
    expect(enderecoDoAviso("c1")).toBe("/clientes/c1/avisar");
    expect(enderecoDoAviso("c1", { causaIds: ["a", "b"], notaId: "n" })).toBe(
      "/clientes/c1/avisar?causaId=a&causaId=b&notaId=n",
    );
  });
  it("corta em 5 causas", () => {
    const url = enderecoDoAviso("c1", { causaIds: ["1", "2", "3", "4", "5", "6"] });
    expect(url.match(/causaId=/g)).toHaveLength(5);
  });
  it("relatórios da competência e do cliente", () => {
    expect(enderecoDosRelatorios("2026-11")).toBe("/relatorios?competencia=2026-11");
    expect(enderecoDosRelatorios("2026-11", "c1")).toBe(
      "/relatorios?clienteId=c1&competencia=2026-11",
    );
  });
  it("as fixtures concordam entre si", () => {
    expect(analiseComPendencia.pendencias[0]?.causaId).toBe(causaTotalNaoFecha.id);
    expect(dadosDaNotaExemplo.notaId).toBe(analiseComPendencia.nota.id);
  });
});
