import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { guardaChaveOpenai } from "./chave-openai.ts";
import { guardaDefinirRota } from "./definir-rota.ts";
import { guardaServiceRole } from "./service-role.ts";
import { guardaUrlMotor } from "./url-motor.ts";

const fixtures = join(import.meta.dirname, "fixtures");
const pasta = (guarda: string, caso: "viola" | "ok") => join(fixtures, guarda, caso);
const arquivos = (violacoes: { arquivo: string }[]) => violacoes.map((v) => v.arquivo).sort();

describe("guarda service_role", () => {
  it("aponta a chave fora de admin.ts, do worker, do .env.example e dos docs", () => {
    expect(arquivos(guardaServiceRole(pasta("service-role", "viola")))).toEqual([
      "apps/web/adapters/supabase/outro.ts",
      "apps/web/app/pagina.ts",
      "apps/web/server/sonda.mts",
      "docs/sonda.ts",
    ]);
  });

  it("aceita a chave nos lugares permitidos", () => {
    expect(guardaServiceRole(pasta("service-role", "ok"))).toEqual([]);
  });

  it("pula arquivo que o git ignora, como o .env.local de cada pessoa, mas não o arquivo novo", () => {
    const raiz = pasta("service-role", "ok");
    const ignorado = join(raiz, "apps/web/.env.local");
    const novo = join(raiz, "apps/web/novo.ts");
    mkdirSync(dirname(ignorado), { recursive: true });
    writeFileSync(ignorado, "SUPABASE_SERVICE_ROLE_KEY=x\n");
    writeFileSync(novo, "process.env.SUPABASE_SERVICE_ROLE_KEY;\n");
    try {
      expect(arquivos(guardaServiceRole(raiz))).toEqual(["apps/web/novo.ts"]);
    } finally {
      rmSync(ignorado);
      rmSync(novo);
    }
  });
});

describe("guarda chave da OpenAI", () => {
  it("aponta a chave fora de packages/ia, do .env.example e dos docs", () => {
    expect(arquivos(guardaChaveOpenai(pasta("chave-openai", "viola")))).toEqual([
      "apps/web/app/pagina.ts",
      "apps/worker/src/ia.ts",
      "docs/sonda.ts",
      "packages/dominio/src/chave.ts",
    ]);
  });

  it("aceita a chave só nos lugares permitidos", () => {
    expect(guardaChaveOpenai(pasta("chave-openai", "ok"))).toEqual([]);
  });
});

describe("guarda definirRota", () => {
  it("aponta route.ts que exporta handler sem definirRota ou exporta outra coisa", () => {
    expect(arquivos(guardaDefinirRota(pasta("definir-rota", "viola")))).toEqual([
      "apps/web/app/api/v1/apelido/route.ts",
      "apps/web/app/api/v1/comentario/route.ts",
      "apps/web/app/api/v1/extra/route.ts",
      "apps/web/app/api/v1/falsa/route.ts",
      "apps/web/app/api/v1/funcao/route.ts",
      "apps/web/app/api/v1/multipla/route.ts",
      "apps/web/app/api/v1/outro-modulo/route.ts",
      "apps/web/app/api/v1/padrao/route.ts",
      "apps/web/app/api/v1/reexporta/route.ts",
      "apps/web/app/api/v1/seta/route.ts",
      "apps/web/app/pagina/route.ts",
      "apps/web/app/sair/route.js",
    ]);
  });

  it("aceita handlers atribuídos à definirRota oficial (inclusive em várias linhas), também fora de app/api", () => {
    expect(guardaDefinirRota(pasta("definir-rota", "ok"))).toEqual([]);
  });

  it("passa quando não existe nenhuma rota", () => {
    expect(guardaDefinirRota(pasta("url-motor", "ok"))).toEqual([]);
  });
});

describe("guarda URLs do motor", () => {
  it("aponta a URL do motor fora do adaptador, do deploy, do .env.example e dos docs", () => {
    expect(arquivos(guardaUrlMotor(pasta("url-motor", "viola")))).toEqual([
      ".github/workflows/ci.yml",
      "apps/web/server/chamada.ts",
      "apps/web/server/sonda.mts",
      "docs/sonda.ts",
      "packages/dominio/src/motor/direto.ts",
    ]);
  });

  it("aceita a URL nos lugares permitidos", () => {
    expect(guardaUrlMotor(pasta("url-motor", "ok"))).toEqual([]);
  });
});
