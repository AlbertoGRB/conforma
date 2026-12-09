// Roda o corpus contra os motores locais e grava a resposta bruta em
// testes/golden/<motor>/<versao>/<caso>.json.
// Uso: pnpm --filter @conforma/motor-receita golden:gerar
// Precisa de MOTOR_REGIME_URL, MOTOR_SIMPLES_URL e, para as entradas oficiais, ENTRADAS_OFICIAIS_DIR.
import { lerConfig } from "../../src/config.ts";
import { carregarCorpus } from "./corpus.ts";
import { chamarDireto, gravarGolden, montarGolden } from "./golden.ts";

const config = lerConfig();
const urls = { regimeUrl: config.regimeUrl, simplesUrl: config.simplesUrl };
const oficiais = process.env.ENTRADAS_OFICIAIS_DIR;
if (!oficiais) {
  console.warn("ENTRADAS_OFICIAIS_DIR não definida: o golden das entradas oficiais fica de fora.");
}

async function versaoDe(motor: "regime-regular" | "simples-nacional"): Promise<string> {
  const rota = motor === "regime-regular" ? "/api/calculadora/dados-abertos/versao" : "/api/versao";
  const origem = motor === "regime-regular" ? urls.regimeUrl : urls.simplesUrl;
  const r = await fetch(`${origem}${rota}`, { signal: AbortSignal.timeout(10_000) });
  const j = (await r.json()) as { versaoApp?: string };
  if (!j.versaoApp) throw new Error(`versão do ${motor} ilegível`);
  return j.versaoApp;
}

const versoes = {
  "regime-regular": await versaoDe("regime-regular"),
  "simples-nacional": await versaoDe("simples-nacional"),
};
let gravados = 0;
for (const caso of carregarCorpus(oficiais)) {
  const direto = await chamarDireto(urls, caso);
  gravarGolden(montarGolden(caso, versoes[caso.motor], direto));
  gravados++;
}
console.log(
  `golden gravado: ${gravados} casos (regime ${versoes["regime-regular"]}, simples ${versoes["simples-nacional"]})`,
);
