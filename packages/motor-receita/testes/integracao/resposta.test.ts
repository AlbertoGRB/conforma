import { describe, expect, it } from "vitest";
import type { Calculo } from "@conforma/dominio/motor";
import { criarMotorReceita } from "../../src/index.ts";
import { executarCaso } from "../ferramentas/executar.ts";
import { casos, config, motor } from "./apoio.ts";

describe("respostas reais do motor", () => {
  it("toda resposta de sucesso traz versaoApp, versaoDb e dataVersaoDb do motor que respondeu", async () => {
    for (const caso of casos.filter((c) => c.grupo !== "oficiais").slice(0, 40)) {
      const r = await executarCaso(motor, caso);
      const versao = r.versao;
      expect(versao, caso.id).toBeDefined();
      expect(versao?.motor, caso.id).toBe(caso.motor);
      expect(versao?.versaoApp).toMatch(/^\d+\.\d+\.\d+$/);
      expect(versao?.versaoDb).toMatch(/^V\d+$/);
      expect(versao?.dataVersaoDb).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("o Simples devolve os erros dos dois lugares, no item certo", async () => {
    const porId = (parte: string) => {
      const c = casos.find((x) => x.id.includes(parte));
      if (!c) throw new Error(`sem caso ${parte}`);
      return c;
    };
    const motivo = await executarCaso(motor, porId("nao-calculado-cativsn-desconhecido"));
    const entrada = await executarCaso(motor, porId("inconsistencia-vsn-003"));
    const mei = await executarCaso(motor, porId("recusada-vsn-019-mei"));
    expect(motivo.ok && (motivo.dados as Calculo).itens[0]).toMatchObject({
      estado: "NAO_CALCULADO",
      erros: [{ codigo: "CATIVSN_DESCONHECIDO", item: 1 }],
    });
    expect(entrada.ok && (entrada.dados as Calculo).itens[0]).toMatchObject({
      estado: "INCONSISTENCIA_ENTRADA",
      erros: [{ codigo: "VSN-003", campo: "valorImpostoSeletivo" }],
    });
    expect(mei.ok === false && mei.erro).toMatchObject({ tipo: "NEGOCIO", codigo: "VSN-019" });
  });

  it("o 422 do regime regular chega com código e detalhe (REG-028)", async () => {
    const r = await motor.calcularRegimeGeral({
      id: "reg-028",
      versao: "1.0.0",
      dhFatoGerador: "2025-09-01T10:00:00-03:00",
      municipio: 3550308,
      uf: "SP",
      tpDoc: 55,
      itens: [
        {
          numero: 1,
          ncm: "84713012",
          cst: "000",
          cClassTrib: "000001",
          baseCalculo: "100.00",
          quantidade: "1",
          unidade: "UN",
        },
      ],
    });
    expect(r.ok === false && r.erro).toMatchObject({ tipo: "NEGOCIO", codigo: "REG-028" });
  });

  it("com o motor parado: tenta de novo duas vezes e devolve INDISPONIVEL, nunca sucesso vazio", async () => {
    const parado = criarMotorReceita({
      ...config,
      regimeUrl: "http://127.0.0.1:1",
      simplesUrl: "http://127.0.0.1:1",
    });
    const inicio = Date.now();
    const r = await parado.baseNfe({
      anoFatoGerador: 2026,
      tipoDocumento: 55,
      natureza: "bem",
      vProd: "1.00",
    });
    expect(r.ok === false && r.erro.tipo).toBe("INDISPONIVEL");
    // 200 ms + 800 ms de espera entre as três tentativas.
    expect(Date.now() - inicio).toBeGreaterThanOrEqual(1000);
  });

  it("rotas de NFS-e: local, indicadores e classificações respondem pela porta", async () => {
    const local = await motor.localDaOperacaoNfse("100301", "2026-11-10");
    expect(local.ok && local.dados).toMatchObject({
      codigoLocalIncidencia: "2",
      localIncidencia: "Endereço do Tomador/Adquirente",
    });
    const inexistente = await motor.localDaOperacaoNfse("000000", "2026-11-10");
    expect(inexistente.ok === false && inexistente.erro.codigo).toBe("NAO_ENCONTRADO");
    const ind = await motor.indicadoresNfse("115013000", "2026-11-10");
    expect(ind.ok && ind.dados.map((i) => i.cIndOp)).toContain("100301");
    const cls = await motor.classificacoesNfse("101011100", "2026-11-10");
    expect(cls.ok && cls.dados.map((c) => c.cClassTrib)).toEqual(["200045", "200046"]);
    const val = await motor.validarIndicadorNfse({
      cIndOp: "020201",
      cClassTrib: "000001",
      nbs: "115013000",
      data: "2026-11-10",
    });
    expect(val.ok && val.dados.valido).toBe(false);
  });
});
