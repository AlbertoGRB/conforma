/** O pedido do recado para a 017: só marcadores, nenhum número e nenhum dado de pessoa. */
import type { Marcador, PedidoDeTexto, ValorMarcador } from "../redacao/index.ts";
import { decimalPositivo, formatarCnpj, formatarCompetencia } from "./formatar.ts";
import { textoDaCausa } from "./regras.ts";
import type { DadosDoRelatorio } from "./tipos.ts";

const AS_TRES_PRIMEIRAS = 3;

function comValorEmJogo(d: DadosDoRelatorio): boolean {
  return decimalPositivo(d.placar.valorEmJogo) && d.secoes.includes("valor_em_jogo");
}

export function pedidoDoRecado(d: DadosDoRelatorio): PedidoDeTexto {
  const geral: Marcador[] = [
    "{mes}",
    ...(comValorEmJogo(d) ? (["{valor_em_jogo}"] as Marcador[]) : []),
  ];
  return {
    tipo: "recado_relatorio",
    tom: d.linguagem === "dono" ? "proximo" : "formal",
    obrigatorios: ["{cliente}", "{escritorio}"],
    fatos: [
      {
        codigo: "resumo_do_mes",
        titulo: "Resumo do mês",
        orientacao: "Fale do mês e, se houver, do valor em aberto, sempre pelos marcadores.",
        campos: [],
        marcadores: geral,
        descricaoProduto: null,
      },
      ...d.causas.slice(0, AS_TRES_PRIMEIRAS).map((c, i) => {
        // O texto leigo não tem algarismo; o do catálogo pode ter, e a IA nunca recebe número.
        const t = textoDaCausa(
          { codigo: c.codigo, titulo: c.titulo, orientacao: c.orientacao },
          "dono",
        );
        return {
          codigo: c.codigo,
          titulo: t.titulo,
          orientacao: t.comoCorrigir,
          campos: [],
          marcadores: [`{notas_${i + 1}}`] as Marcador[],
          descricaoProduto: null,
        };
      }),
    ],
  };
}

export function valoresDoRecado(d: DadosDoRelatorio): Record<Marcador, ValorMarcador> {
  const valores: Record<Marcador, ValorMarcador> = {
    "{cliente}": {
      tipo: "nome",
      valor:
        d.cliente.nomeOcultado || !d.cliente.nome
          ? `CNPJ ${formatarCnpj(d.cliente.cnpj)}`
          : d.cliente.nome,
    },
    "{escritorio}": { tipo: "nome", valor: d.escritorio.nome },
    "{mes}": { tipo: "codigo", valor: formatarCompetencia(d.competencia) },
  };
  if (comValorEmJogo(d)) {
    valores["{valor_em_jogo}"] = { tipo: "dinheiro", valor: d.placar.valorEmJogo };
  }
  d.causas.slice(0, AS_TRES_PRIMEIRAS).forEach((c, i) => {
    valores[`{notas_${i + 1}}`] = { tipo: "contagem", valor: c.notasAbertas };
  });
  return valores;
}
