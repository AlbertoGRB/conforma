import type { z } from "zod";
import {
  ROTAS_V1_RELATORIO,
  type RelatorioDetalhe,
  type RelatorioResumo,
  type UrlDoRelatorio,
  type criarRelatorioEntrada,
} from "@/shared/contratos/v1-relatorio";
import { chamarApi, chamarApiComStatus, chamarApiLista } from "@/shared/lib/chamar-api";

export function listarRelatorios(pagina: number, sinal?: AbortSignal) {
  return chamarApiLista<RelatorioResumo>(`${ROTAS_V1_RELATORIO.relatorios}?pagina=${pagina}`, {
    sinal,
  });
}

export function buscarRelatorio(id: string, sinal?: AbortSignal) {
  return chamarApi<RelatorioDetalhe>(ROTAS_V1_RELATORIO.relatorio(id), { sinal });
}

/** `jaExistia` é o 200: já havia rascunho do mesmo cliente, competência e linguagem. */
export async function criarRelatorio(corpo: z.input<typeof criarRelatorioEntrada>) {
  const { status, dados } = await chamarApiComStatus<RelatorioDetalhe>(
    ROTAS_V1_RELATORIO.relatorios,
    { metodo: "POST", corpo },
  );
  return { relatorio: dados, jaExistia: status === 200 };
}

export function editarRecado(id: string, recado: string) {
  return chamarApi<RelatorioDetalhe>(ROTAS_V1_RELATORIO.relatorio(id), {
    metodo: "PATCH",
    corpo: { recado },
  });
}

export function gerarRelatorio(id: string) {
  return chamarApi<RelatorioResumo>(ROTAS_V1_RELATORIO.gerar(id), {
    metodo: "POST",
    corpo: { recadoRevisado: true },
  });
}

export function buscarUrlDoPdf(id: string) {
  return chamarApi<UrlDoRelatorio>(ROTAS_V1_RELATORIO.pdf(id));
}

export function apagarRelatorio(id: string) {
  return chamarApi<{ apagado: true }>(ROTAS_V1_RELATORIO.relatorio(id), { metodo: "DELETE" });
}
