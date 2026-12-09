import {
  listarCausasConsulta,
  listarFaltandoConsulta,
  listarNotasConsulta,
  placarDoClienteConsulta,
  type Causa,
  type NotaAnalisada,
  type NotaFaltando,
} from "@/shared/contratos/v1-analise";
import * as analise from "../analise/servico";
import type { Resultado } from "../respostas";
import type { FonteDaAnalise } from "./portas";

/**
 * Lê pelo serviço da 004 no mesmo processo. O repositório da 004 usa o cliente do banco com a
 * sessão da pessoa, então o RLS é o mesmo das rotas da 004 e nada passa por `service_role`. O papel
 * (dono e analista) e o limite já foram conferidos pela rota da 007.
 */
const PAGINAS_NO_MAXIMO = 10;
const POR_PAGINA = 100;

function pagina<T>(r: Resultado): { itens: T[]; total: number; temMais: boolean } {
  if (r.tipo !== "lista") throw new Error("a leitura da análise não devolveu uma lista");
  return { itens: r.dados as T[], total: r.paginacao.total, temMais: r.paginacao.temMais };
}

async function todas<T>(
  buscar: (numero: number) => Promise<Resultado>,
  limite = Number.POSITIVE_INFINITY,
): Promise<{ itens: T[]; total: number }> {
  const itens: T[] = [];
  let total = 0;
  for (let numero = 1; numero <= PAGINAS_NO_MAXIMO; numero++) {
    const r = pagina<T>(await buscar(numero));
    itens.push(...r.itens);
    total = r.total;
    if (!r.temMais || itens.length >= limite) break;
  }
  return { itens: itens.slice(0, limite), total };
}

export function criarFonteDaAnalise(): FonteDaAnalise {
  return {
    placar: (ctx, clienteId, competencia) =>
      analise.placarDoCliente(ctx, clienteId, placarDoClienteConsulta.parse({ competencia })),
    async causasAbertas(ctx, clienteId, competencia) {
      const r = await todas<Causa>((numero) =>
        analise.listarCausas(
          ctx,
          listarCausasConsulta.parse({
            clienteId,
            competencia,
            situacao: "aberta",
            ordem: "severidade",
            pagina: numero,
            porPagina: POR_PAGINA,
          }),
        ),
      );
      return r.itens;
    },
    async faltando(ctx, clienteId) {
      const r = await todas<NotaFaltando>((numero) =>
        analise.listarFaltando(
          ctx,
          listarFaltandoConsulta.parse({
            clienteId,
            situacao: "aberta",
            pagina: numero,
            porPagina: POR_PAGINA,
          }),
        ),
      );
      return r.itens;
    },
    notasComPendencia: (ctx, clienteId, competencia, limite) =>
      todas<NotaAnalisada>(
        (numero) =>
          analise.listarNotas(
            ctx,
            listarNotasConsulta.parse({
              clienteId,
              competencia,
              comPendenciaAberta: "sim",
              pagina: numero,
              porPagina: POR_PAGINA,
            }),
          ),
        limite,
      ),
    async catalogo() {
      return { versaoRegras: analise.catalogo().versaoRegras };
    },
  };
}
