/** Módulo do resumo da manhã no worker (spec 013): a rotina `resumo_da_manha`. */
import { redigirComGuardas } from "@conforma/ia/redacao";
import { montarIaDaOpenAI, TEMPO_LIMITE_MS } from "@conforma/ia/openai";
import { TETO_MENSAL_DE_TEXTOS } from "@conforma/ia/teto";
import { criarConsumirLimite, criarContaDaIa } from "@conforma/ia/supabase";
import { createHash, randomBytes } from "node:crypto";
import type { ModuloDoWorker, MontarModulo } from "../base.ts";
import type { DependenciasDoResumo } from "./portas.ts";
import { criarRepositorioDoResumo } from "./repositorio.ts";
import { rotinaDoResumo, type ContextoDoResumo } from "./rotina.ts";

export function montarComDependencias(c: ContextoDoResumo): ModuloDoWorker {
  return { consumidores: [], rotinas: rotinaDoResumo(c) };
}

/** O mesmo limite por minuto do web (`LIMITES.ia`); o teto mensal vem de `@conforma/ia/teto`, um só para os dois. */
const LIMITE_POR_MINUTO = { maximo: 60, janelaSegundos: 60 };

export const montar: MontarModulo = (base) => {
  const ia = montarIaDaOpenAI(process.env);
  const deps: Pick<DependenciasDoResumo, "redigir"> = {
    redigir: (pedido, valores, escritorioId) =>
      redigirComGuardas(
        {
          conta: criarContaDaIa(base.banco),
          redator: ia.redator,
          tempoLimiteMs: TEMPO_LIMITE_MS,
          limitePorMinuto: LIMITE_POR_MINUTO,
          tetoMensalDeTextos: TETO_MENSAL_DE_TEXTOS,
          consumirLimite: criarConsumirLimite(base.banco),
          agora: base.agora,
          registrarLog: (linha) => console.log(linha),
        },
        pedido,
        valores,
        escritorioId,
      ),
  };
  return montarComDependencias({
    repo: criarRepositorioDoResumo(base.banco),
    redigir: deps.redigir,
    urlPublica: () => (process.env["URL_PUBLICA"] ?? "http://localhost:3000").replace(/\/+$/, ""),
    novoToken: () => randomBytes(32).toString("base64url"),
    hashDoToken: (t) => createHash("sha256").update(t).digest("hex"),
    mensageiro: base.mensageiro,
    agora: base.agora,
    log: base.log,
  });
};
