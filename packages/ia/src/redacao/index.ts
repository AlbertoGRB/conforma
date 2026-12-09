import {
  conferirEntrada,
  conferirSaida,
  preencher,
  textoDeReserva,
  type Marcador,
  type PedidoDeTexto,
  type TextoRedigido,
  type ValorMarcador,
} from "@conforma/dominio/redacao";
import { serializarLog } from "@conforma/dominio/log";
import type { ConsumoDeTokens, DependenciasDaRedacao } from "../portas/index.ts";

const SEM_TOKENS: ConsumoDeTokens = { entrada: 0, saida: 0 };

class TempoEsgotado extends Error {}

function comPrazo<T>(promessa: Promise<T>, ms: number): Promise<T> {
  let relogio: ReturnType<typeof setTimeout> | undefined;
  const prazo = new Promise<never>((_, rejeitar) => {
    relogio = setTimeout(() => rejeitar(new TempoEsgotado()), ms);
  });
  return Promise.race([promessa, prazo]).finally(() => clearTimeout(relogio));
}

/**
 * Redige um texto com a IA, com todas as guardas, e nunca falha por causa dela: configuração
 * desligada, sem chave, dado pessoal no pedido, limite por minuto, teto do mês, IA fora do ar,
 * mais de 15 s ou texto recusado viram o texto de reserva. O resultado diz de onde veio.
 *
 * `valores` leva um valor para cada marcador do pedido; é um erro de quem chama faltar algum.
 * A IA só vê os marcadores, nunca os valores.
 */
export async function redigirComGuardas(
  d: DependenciasDaRedacao,
  pedido: PedidoDeTexto,
  valores: Record<Marcador, ValorMarcador>,
  escritorioId: string,
): Promise<TextoRedigido> {
  const inicio = d.agora().getTime();
  const latencia = () => d.agora().getTime() - inicio;

  const permitidos = [...new Set(pedido.fatos.flatMap((f) => f.marcadores))];
  for (const marcador of [...pedido.obrigatorios, ...permitidos]) {
    if (!(marcador in valores)) throw new Error(`pedido sem valor para o marcador ${marcador}`);
  }

  async function reserva(motivo: string, tokens = SEM_TOKENS, p = pedido): Promise<TextoRedigido> {
    const texto = preencher(textoDeReserva(p), valores);
    try {
      await d.conta.registrarUso(escritorioId, { reservas: 1, tokens });
    } catch {
      // o uso é registro; perdê-lo nunca pode tirar o texto do cliente
    }
    d.registrarLog(
      serializarLog({
        nivel: "info",
        evento: "ia_reserva",
        escritorioId,
        motivo,
        tipo: p.tipo,
        consumoEntrada: tokens.entrada,
        consumoSaida: tokens.saida,
        latenciaMs: latencia(),
      }),
    );
    return { texto, origem: "reserva", motivo, modelo: null };
  }

  try {
    const config = await d.conta.config(escritorioId);
    const p: PedidoDeTexto = { ...pedido, tom: config.tom };
    if (!config.ligada) return await reserva("desligada", SEM_TOKENS, p);
    if (!d.redator) return await reserva("sem_chave", SEM_TOKENS, p);

    const nomesDosValores = Object.values(valores)
      .filter((v) => v.tipo === "nome")
      .map((v) => v.valor);
    const proibidos = [...nomesDosValores, ...(await d.conta.nomesConhecidos(escritorioId))];
    const entrada = conferirEntrada(p, proibidos);
    if (!entrada.ok) return await reserva(`entrada_recusada:${entrada.motivo}`, SEM_TOKENS, p);

    const { maximo, janelaSegundos } = d.limitePorMinuto;
    const limite = await d.consumirLimite(`ia:${escritorioId}`, maximo, janelaSegundos);
    if (!limite.permitido) return await reserva("limite_por_minuto", SEM_TOKENS, p);

    if (!(await d.conta.reservarTexto(escritorioId, d.tetoMensalDeTextos))) {
      return await reserva("teto_mensal", SEM_TOKENS, p);
    }

    let resposta;
    try {
      resposta = await comPrazo(d.redator.redigir(p), d.tempoLimiteMs);
    } catch (erro) {
      const motivo = erro instanceof TempoEsgotado ? "tempo_esgotado" : "ia_indisponivel";
      return await reserva(motivo, SEM_TOKENS, p);
    }

    const saida = conferirSaida(resposta.texto, permitidos, p.obrigatorios);
    if (!saida.ok) return await reserva(`saida_recusada:${saida.motivo}`, resposta.tokens, p);

    try {
      await d.conta.registrarUso(escritorioId, { reservas: 0, tokens: resposta.tokens });
    } catch {
      // perder o registro do uso não pode jogar fora um texto bom
    }
    d.registrarLog(
      serializarLog({
        nivel: "info",
        evento: "ia_texto",
        escritorioId,
        tipo: p.tipo,
        modelo: resposta.modelo,
        consumoEntrada: resposta.tokens.entrada,
        consumoSaida: resposta.tokens.saida,
        latenciaMs: latencia(),
      }),
    );
    return {
      texto: preencher(resposta.texto, valores),
      origem: "ia",
      motivo: null,
      modelo: resposta.modelo,
    };
  } catch {
    // Falha do nosso lado (banco, limite): o cliente recebe o texto fixo, nunca um erro.
    return await reserva("erro_interno");
  }
}
