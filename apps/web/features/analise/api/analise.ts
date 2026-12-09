import type { z } from "zod";
import { ROTAS_V1, type Cliente } from "@/shared/contratos/v1";
import {
  ROTAS_V1_ANALISE as R,
  type AnaliseDaNota,
  type CatalogoDaAnalise,
  type Causa,
  type NotaAnalisada,
  type NotaFaltando,
  type Pendencia,
  type ReanaliseEnfileirada,
  type ResultadoDaBaixa,
  type ResumoDaCarteira,
  type ResumoDoCliente,
  type SimplesDoCliente,
  type ignorarEntrada,
  type ignorarFaltandoEntrada,
  type reanalisarEntrada,
  type salvarSimplesEntrada,
} from "@/shared/contratos/v1-analise";
import { chamarApi, chamarApiLista } from "@/shared/lib/chamar-api";
import {
  comConsulta,
  consultaDeCausas,
  consultaDeClientesDoResumo,
  consultaDeFaltando,
  consultaDeNotas,
  consultaDePendenciasDaCausa,
  consultaDoPlacar,
  consultaDoResumo,
  type FiltrosDeCausas,
  type FiltrosDeClientesDoResumo,
  type FiltrosDeFaltando,
  type FiltrosDeNotas,
  type FiltrosDePendenciasDaCausa,
  type FiltrosDeResumo,
} from "../model/consultas";

type Sinal = AbortSignal | undefined;

export const buscarCatalogo = (sinal?: Sinal) =>
  chamarApi<CatalogoDaAnalise>(R.catalogo, { sinal });

export const buscarResumo = (f: FiltrosDeResumo, sinal?: Sinal) =>
  chamarApi<ResumoDaCarteira>(comConsulta(R.resumo, consultaDoResumo(f)), { sinal });

export const listarClientesDoResumo = (f: FiltrosDeClientesDoResumo, sinal?: Sinal) =>
  chamarApiLista<ResumoDoCliente>(comConsulta(R.clientes, consultaDeClientesDoResumo(f)), {
    sinal,
  });

export const buscarPlacarDoCliente = (id: string, competencia?: string, sinal?: Sinal) =>
  chamarApi<ResumoDoCliente>(
    comConsulta(R.placarDoCliente(id), consultaDoPlacar({ competencia })),
    {
      sinal,
    },
  );

export const listarCausas = (f: FiltrosDeCausas, sinal?: Sinal) =>
  chamarApiLista<Causa>(comConsulta(R.causas, consultaDeCausas(f)), { sinal });

export const buscarCausa = (id: string, sinal?: Sinal) => chamarApi<Causa>(R.causa(id), { sinal });

export const buscarAnaliseDaNota = (id: string, sinal?: Sinal) =>
  chamarApi<AnaliseDaNota>(R.analiseDaNota(id), { sinal });

export const listarPendenciasDaCausa = (id: string, f: FiltrosDePendenciasDaCausa, sinal?: Sinal) =>
  chamarApiLista<Pendencia>(comConsulta(R.pendenciasDaCausa(id), consultaDePendenciasDaCausa(f)), {
    sinal,
  });

export const listarNotas = (f: FiltrosDeNotas, sinal?: Sinal) =>
  chamarApiLista<NotaAnalisada>(comConsulta(R.notas, consultaDeNotas(f)), { sinal });

/** A chave vai só no corpo do POST: nunca em URL, nunca em chave de consulta. */
export const buscarNotaPorChave = (chave: string, sinal?: Sinal) =>
  chamarApi<NotaAnalisada | null>(R.buscarNota, { metodo: "POST", corpo: { chave }, sinal });

export const listarFaltando = (f: FiltrosDeFaltando, sinal?: Sinal) =>
  chamarApiLista<NotaFaltando>(comConsulta(R.faltando, consultaDeFaltando(f)), { sinal });

export const ignorarFaltando = (id: string, corpo: z.input<typeof ignorarFaltandoEntrada>) =>
  chamarApi<NotaFaltando>(R.ignorarFaltando(id), { metodo: "POST", corpo });

export const corrigirCausa = (id: string) =>
  chamarApi<ResultadoDaBaixa>(R.corrigirCausa(id), { metodo: "POST", corpo: {} });
export const ignorarCausa = (id: string, corpo: z.input<typeof ignorarEntrada>) =>
  chamarApi<ResultadoDaBaixa>(R.ignorarCausa(id), { metodo: "POST", corpo });
export const reabrirCausa = (id: string) =>
  chamarApi<ResultadoDaBaixa>(R.reabrirCausa(id), { metodo: "POST", corpo: {} });
export const corrigirPendencia = (id: string) =>
  chamarApi<ResultadoDaBaixa>(R.corrigirPendencia(id), { metodo: "POST", corpo: {} });
export const ignorarPendencia = (id: string, corpo: z.input<typeof ignorarEntrada>) =>
  chamarApi<ResultadoDaBaixa>(R.ignorarPendencia(id), { metodo: "POST", corpo });
export const reabrirPendencia = (id: string) =>
  chamarApi<ResultadoDaBaixa>(R.reabrirPendencia(id), { metodo: "POST", corpo: {} });

export const buscarSimples = (clienteId: string, sinal?: Sinal) =>
  chamarApi<SimplesDoCliente>(R.simplesDoCliente(clienteId), { sinal });
export const salvarSimples = (clienteId: string, corpo: z.input<typeof salvarSimplesEntrada>) =>
  chamarApi<SimplesDoCliente>(R.simplesDoCliente(clienteId), { metodo: "PUT", corpo });
export const reanalisar = (corpo: z.input<typeof reanalisarEntrada>) =>
  chamarApi<ReanaliseEnfileirada>(R.reanalisar, { metodo: "POST", corpo });

/* ---------- Carteira: cadastro (001) juntado ao placar (004) no navegador ---------- */

const PAGINAS_DA_CARTEIRA = 5;
const POR_PAGINA_DA_CARTEIRA = 100;
export const TETO_DA_CARTEIRA = PAGINAS_DA_CARTEIRA * POR_PAGINA_DA_CARTEIRA;

async function todasAsPaginas<T>(
  buscar: (pagina: number) => Promise<{ dados: T[]; paginacao: { totalDePaginas: number } }>,
): Promise<{ dados: T[]; truncada: boolean }> {
  const primeira = await buscar(1);
  const ultima = Math.min(primeira.paginacao.totalDePaginas, PAGINAS_DA_CARTEIRA);
  const resto = await Promise.all(
    Array.from({ length: Math.max(0, ultima - 1) }, (_, i) => buscar(i + 2)),
  );
  return {
    dados: [primeira, ...resto].flatMap((p) => p.dados),
    truncada: primeira.paginacao.totalDePaginas > PAGINAS_DA_CARTEIRA,
  };
}

export type ClienteComPlacar = {
  cliente: Cliente;
  /** null = o cliente não aparece no placar do período: "sem dados", nunca "conforme". */
  resumo: ResumoDoCliente | null;
};

export async function buscarCarteiraCompleta(competencia: string | undefined, sinal?: Sinal) {
  const [cadastro, placar] = await Promise.all([
    todasAsPaginas((pagina) =>
      chamarApiLista<Cliente>(
        `${ROTAS_V1.clientes}?pagina=${pagina}&porPagina=${POR_PAGINA_DA_CARTEIRA}`,
        { sinal },
      ),
    ),
    todasAsPaginas((pagina) =>
      listarClientesDoResumo(
        { competencia, ordem: "nome", pagina, porPagina: POR_PAGINA_DA_CARTEIRA },
        sinal,
      ),
    ),
  ]);
  const placarPorCliente = new Map(placar.dados.map((r) => [r.clienteId, r]));
  const clientes: ClienteComPlacar[] = cadastro.dados.map((cliente) => ({
    cliente,
    resumo: placarPorCliente.get(cliente.id) ?? null,
  }));
  return { clientes, truncada: cadastro.truncada || placar.truncada };
}
