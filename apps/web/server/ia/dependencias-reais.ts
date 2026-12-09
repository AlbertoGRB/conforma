import { montarIaDaOpenAI, TEMPO_LIMITE_MS } from "@conforma/ia/openai";
import { criarConsumirLimite, criarContaDaIa } from "@conforma/ia/supabase";
import { clienteAdmin } from "@/adapters/supabase/admin";
import { criarRepositorioIa } from "@/adapters/supabase/repositorio-ia";
import { TETO_MENSAL_DE_TEXTOS } from "@/shared/contratos/v1-ia";
import { LIMITES } from "../limites";
import type { DependenciasDaIa } from "./portas";

/** Só o servidor de verdade passa por aqui; os testes montam as dependências à mão. */
export function montarDependenciasReaisDaIa(): DependenciasDaIa {
  // Sem chave a IA fica de fora e todo texto sai da reserva; não é erro de servidor.
  const { redator, explicador, modelo } = montarIaDaOpenAI(process.env);
  const { maximo, janelaSegundos } = LIMITES.ia;
  return {
    repositorio: criarRepositorioIa(),
    conta: criarContaDaIa(clienteAdmin()),
    redator,
    explicador,
    modelo,
    tempoLimiteMs: TEMPO_LIMITE_MS,
    limitePorMinuto: { maximo, janelaSegundos },
    tetoMensalDeTextos: TETO_MENSAL_DE_TEXTOS,
    consumirLimite: criarConsumirLimite(clienteAdmin()),
    agora: () => new Date(),
    registrarLog: (linha) => console.log(linha),
  };
}
