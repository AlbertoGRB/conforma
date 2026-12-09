import { randomInt } from "node:crypto";
import {
  criarCodigosDoResumo,
  criarDescadastroDoResumo,
  criarRepositorioDoResumo,
} from "@/adapters/supabase/repositorio-resumo";
import type { DependenciasDoResumo } from "./portas";

/** Só o servidor de verdade passa por aqui; os testes montam as dependências à mão. */
export function montarDependenciasReaisDoResumo(): DependenciasDoResumo {
  return {
    repositorio: criarRepositorioDoResumo(),
    codigos: criarCodigosDoResumo(),
    descadastro: criarDescadastroDoResumo(),
    novoCodigo: () => String(randomInt(0, 1_000_000)).padStart(6, "0"),
    agora: () => new Date(),
  };
}
