import { readFileSync } from "node:fs";
import { join } from "node:path";
import { criarMotorReceita, lerConfig } from "../../src/index.ts";
import { carregarCorpus } from "../ferramentas/corpus.ts";

export const config = lerConfig();
export const urls = { regimeUrl: config.regimeUrl, simplesUrl: config.simplesUrl };
export const motor = criarMotorReceita(config);
export const oficiaisDir = process.env.ENTRADAS_OFICIAIS_DIR;
export const casos = carregarCorpus(oficiaisDir);

// Versões fixadas em deploy/motores/versao.env, a única fonte (a vigia troca o arquivo).
export function versaoFixada(): Record<"regime-regular" | "simples-nacional", string> {
  const texto = readFileSync(
    join(import.meta.dirname, "..", "..", "..", "..", "deploy", "motores", "versao.env"),
    "utf8",
  );
  const valor = (chave: string) =>
    texto
      .split(/\r?\n/)
      .find((linha) => linha.startsWith(`${chave}=`))
      ?.slice(chave.length + 1)
      .trim();
  const regime = valor("REGIME_REGULAR_TAG");
  const simples = valor("SIMPLES_NACIONAL_TAG");
  if (!regime || !simples)
    throw new Error("versao.env sem REGIME_REGULAR_TAG ou SIMPLES_NACIONAL_TAG");
  return { "regime-regular": regime, "simples-nacional": simples };
}
