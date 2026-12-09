import { analiseDaNota, listarCausas, placarDoCliente, resumo } from "@/server/analise/servico";
import type { Contexto } from "@/server/portas";
import { obterCliente } from "@/server/servicos/clientes";
import type { Causa } from "@/shared/contratos/v1-analise";
import { listarCausasConsulta } from "@/shared/contratos/v1-analise";
import {
  fatosDaNota,
  fatosDasPendencias,
  fatosDoCliente,
  fatosDoPainel,
  type FatosDaTela,
} from "./fatos";
import type { PerguntaAoAssistente } from "./servico";

const NADA: FatosDaTela = { fatos: [], nomes: [] };

/** A competência do mês corrente em São Paulo, a mesma que o painel e o cliente abrem. */
function competenciaDoMes(agora: Date): string {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(agora);
  const valor = (t: string) => partes.find((p) => p.type === t)?.value ?? "";
  return `${valor("year")}-${valor("month")}`;
}

/**
 * Lê o que a tela mostra pelos mesmos serviços das rotas, com a sessão da pessoa: o RLS decide o
 * que ela vê. Tela sem dado do escritório (importar, configurações) não lê nada.
 */
export async function lerTela(ctx: Contexto, e: PerguntaAoAssistente): Promise<FatosDaTela> {
  const competencia = e.competencia ?? competenciaDoMes(new Date());
  switch (e.tela) {
    case "painel":
      return fatosDoPainel(await resumo(ctx, { competencia }));
    case "cliente":
    case "aviso": {
      if (!e.recursoId) return NADA;
      const cliente = await obterCliente(ctx, e.recursoId);
      const placar = await placarDoCliente(ctx, e.recursoId, { competencia }).catch(() => null);
      return fatosDoCliente(cliente, placar);
    }
    case "nota":
      return e.recursoId ? fatosDaNota(await analiseDaNota(ctx, e.recursoId)) : NADA;
    case "pendencias": {
      const r = await listarCausas(
        ctx,
        listarCausasConsulta.parse({ porPagina: 10, competencia: e.competencia ?? undefined }),
      );
      if (r.tipo !== "lista") return NADA;
      return fatosDasPendencias(r.dados as Causa[], r.paginacao.total);
    }
    default:
      return NADA;
  }
}
