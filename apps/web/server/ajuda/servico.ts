import type { z } from "zod";
import { conferirExplicacao, melhorResposta, reduzirParaIA } from "@conforma/dominio/ajuda";
import { preencher, type Marcador } from "@conforma/dominio/redacao";
import { dependenciasDaIa } from "@/server/ia/dependencias";
import type { ConsumoDeTokens } from "@/server/ia/portas";
import { LIMITES } from "@/server/limites";
import { serializarLog } from "@/server/log";
import type { Contexto } from "@/server/portas";
import type { perguntarEntrada, RespostaDoAssistente } from "@/shared/contratos/v1-ajuda";
import { TETO_MENSAL_DE_TEXTOS } from "@/shared/contratos/v1-ia";
import { GLOSSARIO, MANUAL, VISAO_GERAL } from "@/shared/manual/conteudo";
import type { IdDaTela } from "@/shared/manual/tipos";
import type { FatosDaTela } from "./fatos";
import { lerTela } from "./tela";

export type PerguntaAoAssistente = z.output<typeof perguntarEntrada>;

/** Lê o que a tela mostra com a sessão da pessoa; os testes trocam por um falso. */
export type LeitorDaTela = (ctx: Contexto, e: PerguntaAoAssistente) => Promise<FatosDaTela>;

let leitor: LeitorDaTela = lerTela;

export function usarLeitorDaTela(novo: LeitorDaTela | null): void {
  leitor = novo ?? lerTela;
}

const SEM_TOKENS: ConsumoDeTokens = { entrada: 0, saida: 0 };

/** Lista numerada vira lista com hífen: o "1." de um passo não é número que a guarda precise ver. */
const semNumeracaoDeLista = (texto: string) => texto.replace(/^(\s*)\d{1,2}[.)]\s+/gm, "$1- ");

class TempoEsgotado extends Error {}

function comPrazo<T>(promessa: Promise<T>, ms: number): Promise<T> {
  let relogio: ReturnType<typeof setTimeout> | undefined;
  const prazo = new Promise<never>((_, rejeitar) => {
    relogio = setTimeout(() => rejeitar(new TempoEsgotado()), ms);
  });
  return Promise.race([promessa, prazo]).finally(() => clearTimeout(relogio));
}

/** O texto confiável que vai para a IA: só o que nós escrevemos, sem dado de ninguém. */
export function textoDoManual(tela: IdDaTela): string {
  const e = MANUAL[tela];
  return [
    VISAO_GERAL,
    `Tela: ${e.titulo}`,
    `Para que serve: ${e.paraQueServe}`,
    "Como usar:",
    ...e.comoUsar.map((passo) => `- ${passo}`),
    "Perguntas frequentes desta tela:",
    ...e.perguntas.map((p) => `P: ${p.pergunta} R: ${p.resposta}`),
    "Glossário:",
    ...GLOSSARIO.map((t) => `${t.termo}: ${t.explicacao}`),
  ].join("\n");
}

/** Sem a IA: a pergunta pronta mais parecida (da tela, depois do glossário) ou o resumo da tela. */
export function respostaDoManual(
  tela: IdDaTela,
  pergunta: string,
  motivo: string,
): RespostaDoAssistente {
  const e = MANUAL[tela];
  const prontas = [
    ...e.perguntas,
    ...GLOSSARIO.map((t) => ({ pergunta: `O que é ${t.termo}?`, resposta: t.explicacao })),
  ];
  const achada = melhorResposta(pergunta, prontas);
  if (achada) {
    return { resposta: achada.resposta, origem: "manual", motivo, perguntaPronta: achada.pergunta };
  }
  const passos = e.comoUsar.map((passo, i) => `${i + 1}. ${passo}`).join("\n");
  return {
    resposta: `Não achei uma resposta pronta para essa pergunta. ${e.paraQueServe}\n\nComo usar:\n${passos}`,
    origem: "manual",
    motivo,
    perguntaPronta: null,
  };
}

/**
 * O assistente da spec 019: explica a tela com a IA quando pode, e nunca falha por causa dela.
 * IA desligada, sem chave, limite, teto do mês, IA fora do ar, mais de 15 s ou resposta recusada
 * pela guarda viram a resposta do manual. A tela é lida com a sessão da pessoa (o RLS vale) e
 * reduzida antes de sair: nome vira marcador, CPF, CNPJ, chave, telefone e e-mail saem.
 */
export async function perguntarAoAssistente(
  ctx: Contexto,
  e: PerguntaAoAssistente,
): Promise<RespostaDoAssistente> {
  const d = await dependenciasDaIa();
  const inicio = Date.now();
  const { escritorioId } = ctx;

  function registrar(r: RespostaDoAssistente, tokens: ConsumoDeTokens, modelo: string | null) {
    d.registrarLog(
      serializarLog({
        nivel: "info",
        evento: "ajuda_resposta",
        escritorioId,
        tela: e.tela,
        origem: r.origem,
        motivo: r.motivo,
        modelo,
        consumoEntrada: tokens.entrada,
        consumoSaida: tokens.saida,
        latenciaMs: Date.now() - inicio,
      }),
    );
    return r;
  }

  const peloManual = (motivo: string, tokens = SEM_TOKENS) =>
    registrar(respostaDoManual(e.tela, e.pergunta, motivo), tokens, null);

  try {
    const config = await d.conta.config(escritorioId);
    if (!config.ligada) return peloManual("desligada");
    if (!d.explicador) return peloManual("sem_chave");

    const { maximo, janelaSegundos } = LIMITES.ia;
    const limite = await d.consumirLimite(`ia:${escritorioId}`, maximo, janelaSegundos);
    if (!limite.permitido) return peloManual("limite_por_minuto");
    if (!(await d.conta.reservarTexto(escritorioId, TETO_MENSAL_DE_TEXTOS))) {
      return peloManual("teto_mensal");
    }

    // A tela é um extra: se não der para ler, a IA explica só com o manual.
    const tela = await leitor(ctx, e).catch((): FatosDaTela => ({ fatos: [], nomes: [] }));
    const nomes = [...new Set([...tela.nomes, ...(await d.conta.nomesConhecidos(escritorioId))])];
    const reduzidos = reduzirParaIA([...tela.fatos, e.pergunta], nomes);
    const pergunta = reduzidos.textos.at(-1)!;
    const manual = textoDoManual(e.tela);

    let resposta;
    try {
      resposta = await comPrazo(
        d.explicador.explicar({
          tela: e.tela,
          manual,
          fatos: reduzidos.textos.slice(0, -1),
          pergunta,
        }),
        d.tempoLimiteMs,
      );
    } catch (erro) {
      return peloManual(erro instanceof TempoEsgotado ? "tempo_esgotado" : "ia_indisponivel");
    }

    const texto = semNumeracaoDeLista(resposta.texto);
    const permitidos = Object.keys(reduzidos.valores) as Marcador[];
    const guarda = conferirExplicacao(texto, permitidos, `${manual}\n${pergunta}`, nomes);
    if (!guarda.ok) {
      await d.conta
        .registrarUso(escritorioId, { reservas: 1, tokens: resposta.tokens })
        .catch(() => {});
      return peloManual(`resposta_recusada:${guarda.motivo}`, resposta.tokens);
    }

    await d.conta
      .registrarUso(escritorioId, { reservas: 0, tokens: resposta.tokens })
      .catch(() => {});
    return registrar(
      {
        resposta: preencher(texto, reduzidos.valores),
        origem: "ia",
        motivo: null,
        perguntaPronta: null,
      },
      resposta.tokens,
      resposta.modelo,
    );
  } catch {
    // Falha do nosso lado (banco, limite): a pessoa recebe o manual, nunca um erro.
    return peloManual("erro_interno");
  }
}
