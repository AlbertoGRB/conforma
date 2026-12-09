import { describe, expect, it } from "vitest";
import {
  CATALOGO,
  CATALOGO_DE_MOTIVOS,
  CODIGOS_DE_PENDENCIA,
  LIMITE_DO_CENTAVO,
  MOTIVOS_NAO_APURADO,
  TETO_DE_PENDENCIAS_POR_NOTA,
  VERSAO_REGRAS,
} from "./index.ts";

const SEM_ALGARISMO = /^\D*$/;

describe("catálogo de pendências", () => {
  it("tem os doze códigos, cada um com texto, severidade e campos", () => {
    expect(Object.keys(CATALOGO).sort()).toEqual([...CODIGOS_DE_PENDENCIA].sort());
    expect(CODIGOS_DE_PENDENCIA).toHaveLength(12);
    for (const codigo of CODIGOS_DE_PENDENCIA) {
      const item = CATALOGO[codigo];
      expect(item.titulo.length, codigo).toBeGreaterThan(0);
      expect(item.oQueEstaErrado.length, codigo).toBeGreaterThan(0);
      expect(item.impacto.length, codigo).toBeGreaterThan(0);
      expect(item.orientacao.length, codigo).toBeGreaterThan(0);
      expect(["bloqueia", "corrigir", "revisar"], codigo).toContain(item.severidade);
      expect(Array.isArray(item.campos), codigo).toBe(true);
    }
  });

  it("título e orientação não têm algarismo (a guarda da IA recusaria o aviso)", () => {
    for (const codigo of CODIGOS_DE_PENDENCIA) {
      expect(CATALOGO[codigo].titulo, `${codigo} título`).toMatch(SEM_ALGARISMO);
      expect(CATALOGO[codigo].orientacao, `${codigo} orientação`).toMatch(SEM_ALGARISMO);
    }
  });

  it("as severidades seguem a regra: o que o motor recusa bloqueia, valor corrige, um centavo revisa", () => {
    expect(CATALOGO.xml_fora_do_leiaute.severidade).toBe("bloqueia");
    expect(CATALOGO.classificacao_incompativel.severidade).toBe("bloqueia");
    expect(CATALOGO.indicador_incompativel.severidade).toBe("bloqueia");
    expect(CATALOGO.arredondamento_um_centavo.severidade).toBe("revisar");
    expect(CATALOGO.total_nao_fecha.severidade).toBe("corrigir");
    expect(CATALOGO.base_diferente.severidade).toBe("corrigir");
  });
});

describe("catálogo de motivos de nota não apurada", () => {
  it("tem os quinze motivos, cada um com título e o que fazer", () => {
    expect(Object.keys(CATALOGO_DE_MOTIVOS).sort()).toEqual([...MOTIVOS_NAO_APURADO].sort());
    expect(MOTIVOS_NAO_APURADO).toHaveLength(15);
    for (const motivo of MOTIVOS_NAO_APURADO) {
      expect(CATALOGO_DE_MOTIVOS[motivo].titulo.length, motivo).toBeGreaterThan(0);
      expect(CATALOGO_DE_MOTIVOS[motivo].oQueFazer.length, motivo).toBeGreaterThan(0);
    }
  });
});

describe("constantes", () => {
  it("versão das regras, limite do centavo e teto por nota", () => {
    expect(VERSAO_REGRAS).toBe("1.0.0");
    expect(LIMITE_DO_CENTAVO).toBe(1n);
    expect(TETO_DE_PENDENCIAS_POR_NOTA).toBe(200);
  });
});
