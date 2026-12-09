import type { z } from "zod";
import {
  ROTAS_V1,
  type Escritorio,
  type aceitesEntrada,
  type atualizarEscritorioEntrada,
  type criarEscritorioEntrada,
} from "@/shared/contratos/v1";
import { chamarApi } from "@/shared/lib/chamar-api";

export function buscarEscritorio(sinal?: AbortSignal) {
  return chamarApi<Escritorio>(ROTAS_V1.escritorio, { sinal });
}

export function criarEscritorio(corpo: z.input<typeof criarEscritorioEntrada>) {
  return chamarApi<Escritorio>(ROTAS_V1.escritorios, { metodo: "POST", corpo });
}

export function atualizarEscritorio(corpo: z.input<typeof atualizarEscritorioEntrada>) {
  return chamarApi<Escritorio>(ROTAS_V1.escritorio, { metodo: "PATCH", corpo });
}

export function enviarLogo(arquivo: File) {
  const formulario = new FormData();
  formulario.append("arquivo", arquivo);
  return chamarApi<Escritorio>(ROTAS_V1.logo, { metodo: "PUT", formulario });
}

export function registrarAceites(corpo: z.input<typeof aceitesEntrada>) {
  return chamarApi<{ aceitos: string[] }>(ROTAS_V1.aceites, { metodo: "POST", corpo });
}
