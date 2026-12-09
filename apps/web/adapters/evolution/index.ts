import type { CanalWhatsApp } from "@conforma/dominio/mensagem";
import { exigirVariavel } from "@/server/ambiente";
import { criarCanalEvolution } from "./cliente";

/** O canal do servidor web: URL e chave da Evolution vêm do ambiente, só na hora de usar. */
export function criarCanalEvolutionDoAmbiente(): CanalWhatsApp {
  return criarCanalEvolution({
    url: exigirVariavel("EVOLUTION_URL"),
    chaveApi: exigirVariavel("EVOLUTION_API_KEY"),
  });
}

export { ErroEvolution } from "./cliente";
