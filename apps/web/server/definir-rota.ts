import { podeEscrever } from "@conforma/dominio/plano";
import { z } from "zod";
import type { Papel } from "@/shared/contratos/v1";
import { exigirEscritorio, contextoDaRequisicao, exigirPapel } from "./contexto";
import { dependencias } from "./dependencias";
import { ErroDeBanco, ErroDeRota, erroDeRotaDoBanco, type Detalhe } from "./erros";
import { ipReal } from "./ip-real";
import { LIMITES, type NomeRegra } from "./limites";
import { limitarTaxa } from "./limitar-taxa";
import { serializarLog } from "./log";
import type { Contexto, ContextoSemEscritorio, PortaConta } from "./portas";
import type { Resultado } from "./respostas";

const UM_MEGA = 1024 * 1024;
const METODOS_QUE_ALTERAM = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type Saida<T> = T extends z.ZodType ? z.output<T> : undefined;

export type OpcoesDaRota<
  Pub extends boolean,
  Sem extends boolean,
  C extends z.ZodType | undefined,
  Q extends z.ZodType | undefined,
  P extends z.ZodType | undefined,
> = {
  /** Rota pública não pede sessão. O padrão é exigir. */
  publica?: Pub;
  /** Aceita quem entrou mas ainda não tem escritório (criar escritório, `eu`, sair). */
  semEscritorio?: Sem;
  /** Papéis que podem chamar. O padrão é qualquer membro. */
  papeis?: readonly Papel[];
  /**
   * Regras aplicadas antes do Zod. Regra por e-mail não entra aqui: o e-mail só existe
   * depois da validação, então o handler chama `limitarTaxa` com ele.
   */
  limite: NomeRegra | readonly NomeRegra[];
  corpo?: C;
  consulta?: Q;
  parametros?: P;
  /** Em bytes. O padrão é 1 MB. */
  tamanhoMaximo?: number;
  /** O corpo é `multipart/form-data` e chega ao handler como `formulario`. */
  multipart?: boolean;
  /**
   * Confere o token do Turnstile do cabeçalho `X-Turnstile` antes de ler o corpo: quem não
   * resolveu o desafio não faz o servidor ler um envio grande. Recusa como VALIDACAO no campo
   * `tokenTurnstile`.
   */
  turnstile?: boolean;
  /** Exige o cabeçalho `Idempotency-Key` (UUID) e o entrega ao handler. */
  idempotente?: boolean;
  /**
   * Webhook de servidor para servidor (Asaas, Evolution, e-mail de entrada). Só vale com
   * `publica`: pula a conferência de Origin e entrega o corpo cru em `corpoBruto`, para o
   * handler conferir a assinatura antes de interpretar qualquer coisa. Com `corpo`, o Zod
   * roda sobre o mesmo JSON depois da leitura.
   */
  webhook?: boolean;
  /**
   * Spec 008: com a conta `suspensa` ou `cancelada`, método que altera dado responde 422
   * REGRA_DE_NEGOCIO com o detalhe `CONTA_SUSPENSA`. O padrão é `true` em POST, PUT, PATCH e
   * DELETE; plano, termos e exportação passam `false`.
   * Só vale onde há escritório na sessão: rota `publica` (webhook, link de envio) e rota
   * `semEscritorio` (login, criar escritório, aceitar convite) não passam por aqui. Quem recebe
   * dado por rota pública descobre o escritório sozinho (apelido, token do link) e confere
   * `dependencias().conta.situacao(escritorioId)` com `podeEscrever` antes de gravar.
   */
  exigeContaAtiva?: boolean;
};

export type Argumentos<
  Pub extends boolean,
  Sem extends boolean,
  C extends z.ZodType | undefined,
  Q extends z.ZodType | undefined,
  P extends z.ZodType | undefined,
> = {
  req: Request;
  idRequisicao: string;
  ip: string;
  ctx: Pub extends true ? null : Sem extends true ? ContextoSemEscritorio : Contexto;
  corpo: Saida<C>;
  consulta: Saida<Q>;
  parametros: Saida<P>;
  formulario: FormData | null;
  chaveDeIdempotencia: string | null;
  /** Só com `webhook`: os bytes exatos do corpo, para conferir HMAC ou token. */
  corpoBruto: Uint8Array | null;
};

export type ManipuladorDeRota = (
  req: Request,
  contexto: { params: Promise<Record<string, string>> },
) => Promise<Response>;

function detalhesDoZod(erro: z.ZodError, prefixo = ""): Detalhe[] {
  const detalhes: Detalhe[] = [];
  for (const problema of erro.issues) {
    const caminho = problema.path.map(String);
    if (problema.code === "unrecognized_keys") {
      for (const chave of problema.keys) {
        detalhes.push({ campo: [...caminho, chave].join("."), codigo: "unrecognized_keys" });
      }
    } else {
      detalhes.push({
        campo: [prefixo, ...caminho].filter(Boolean).join("."),
        codigo: problema.code,
      });
    }
  }
  return detalhes;
}

function validar<T extends z.ZodType>(esquema: T, entrada: unknown): z.output<T> {
  const resultado = esquema.safeParse(entrada);
  if (!resultado.success) {
    throw new ErroDeRota(
      "VALIDACAO",
      "Alguns campos estão inválidos.",
      detalhesDoZod(resultado.error),
    );
  }
  return resultado.data;
}

function recusarPeloTamanhoDeclarado(req: Request, maximo: number): void {
  const declarado = Number(req.headers.get("content-length"));
  if (Number.isFinite(declarado) && declarado > maximo) {
    throw new ErroDeRota("CORPO_GRANDE", "O corpo da requisição passa do tamanho permitido.");
  }
}

async function lerBytes(req: Request, maximo: number): Promise<Uint8Array<ArrayBuffer>> {
  if (!req.body) return new Uint8Array();
  const leitor = req.body.getReader();
  const partes: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    total += value.byteLength;
    if (total > maximo) {
      await leitor.cancel();
      throw new ErroDeRota("CORPO_GRANDE", "O corpo da requisição passa do tamanho permitido.");
    }
    partes.push(value);
  }
  const todos = new Uint8Array(total);
  let posicao = 0;
  for (const parte of partes) {
    todos.set(parte, posicao);
    posicao += parte.byteLength;
  }
  return todos;
}

async function exigirContaAtiva(conta: PortaConta, escritorioId: string): Promise<void> {
  if (podeEscrever(await conta.situacao(escritorioId))) return;
  throw new ErroDeRota(
    "REGRA_DE_NEGOCIO",
    "A conta está só para leitura. Regularize o plano para voltar a alterar dados.",
    [{ campo: "conta", codigo: "CONTA_SUSPENSA" }],
  );
}

function conferirOrigin(req: Request, origemPropria: string): void {
  const origem = req.headers.get("origin");
  if (origem !== origemPropria) {
    throw new ErroDeRota("SEM_PERMISSAO", "Origem da requisição não permitida.");
  }
}

/** Caminho sem identificadores, para o log não carregar id de cliente nem CNPJ. */
/** Tira da rota o que identifica alguém ou dá acesso: id, CNPJ e token de link (base64url longo). */
function rotaParaLog(req: Request): string {
  return new URL(req.url).pathname
    .split("/")
    .map((trecho) => {
      if (UUID.test(trecho)) return "{id}";
      if (/^[0-9A-Za-z]{14}$/.test(trecho)) return "{cnpj}";
      if (/^[A-Za-z0-9_-]{32,}$/.test(trecho)) return "{token}";
      return trecho;
    })
    .join("/");
}

function responder(resultado: Resultado, cabecalhos: Headers, urlPublica: string): Response {
  switch (resultado.tipo) {
    case "dados":
      return Response.json(
        { dados: resultado.dados },
        { status: resultado.status, headers: cabecalhos },
      );
    case "lista":
      return Response.json(
        { dados: resultado.dados, paginacao: resultado.paginacao },
        { status: 200, headers: cabecalhos },
      );
    case "vazio":
      return new Response(null, { status: 204, headers: cabecalhos });
    case "redirecionar":
      cabecalhos.set("location", new URL(resultado.para, urlPublica).toString());
      return new Response(null, { status: 303, headers: cabecalhos });
  }
}

/**
 * Quem pediu fechou ou recarregou a página no meio do envio: a leitura do corpo cai com "aborted"
 * e ninguém vai ler a resposta. É desistência (499), não falha do servidor.
 */
function clienteDesistiu(req: Request, erro: unknown): boolean {
  return req.signal.aborted || (erro instanceof Error && erro.message === "aborted");
}

/**
 * Toda rota nasce daqui. A ordem é sempre a mesma: id da requisição, tamanho do corpo, Origin,
 * sessão e papel, limite, conta ativa, Turnstile, Zod estrito, handler, envelope e log sem dado
 * pessoal.
 */
export function definirRota<
  Pub extends boolean = false,
  Sem extends boolean = false,
  C extends z.ZodType | undefined = undefined,
  Q extends z.ZodType | undefined = undefined,
  P extends z.ZodType | undefined = undefined,
>(
  opcoes: OpcoesDaRota<Pub, Sem, C, Q, P>,
  handler: (argumentos: Argumentos<Pub, Sem, C, Q, P>) => Promise<Resultado>,
): ManipuladorDeRota {
  if (opcoes.webhook && !opcoes.publica) {
    throw new Error("definirRota: webhook só existe em rota pública");
  }
  const regras = ([] as NomeRegra[]).concat(opcoes.limite);
  const maximoDoCorpo = opcoes.tamanhoMaximo ?? UM_MEGA;

  return async (req, contextoDoNext) => {
    const inicio = Date.now();
    const idRequisicao = crypto.randomUUID(); // 1
    const d = await dependencias();
    const cabecalhos = new Headers({ "x-request-id": idRequisicao, "cache-control": "no-store" });
    const ip = ipReal(req);
    let ctx: ContextoSemEscritorio | null = null;
    let status = 500;
    let codigo: string | undefined;
    let tipoDoErroInterno: string | undefined;

    const escreve = METODOS_QUE_ALTERAM.has(req.method.toUpperCase());

    try {
      recusarPeloTamanhoDeclarado(req, maximoDoCorpo); // 2
      if (escreve && !opcoes.webhook) conferirOrigin(req, new URL(d.urlPublica()).origin); // 3

      if (!opcoes.publica) {
        // 4
        ctx = await contextoDaRequisicao();
        if (!opcoes.semEscritorio) exigirEscritorio(ctx);
        if (opcoes.papeis) exigirPapel(ctx, opcoes.papeis);
      }

      // 5
      for (const regra of regras) {
        const chave = LIMITES[regra].chave;
        if (chave === "ip") await limitarTaxa(regra, ip);
        else if (chave === "pessoa" && ctx) await limitarTaxa(regra, ctx.usuarioId);
        else if (chave === "escritorio" && ctx?.escritorioId)
          await limitarTaxa(regra, ctx.escritorioId);
      }
      if (ctx?.escritorioId && !regras.includes("escritorio")) {
        await limitarTaxa("escritorio", ctx.escritorioId);
      }

      // 5b
      if (
        escreve &&
        opcoes.exigeContaAtiva !== false &&
        ctx?.escritorioId &&
        !opcoes.semEscritorio
      ) {
        await exigirContaAtiva(d.conta, ctx.escritorioId);
      }

      // 5c
      if (opcoes.turnstile && !(await d.turnstile(req.headers.get("x-turnstile") ?? "", ip))) {
        throw new ErroDeRota("VALIDACAO", "Não foi possível confirmar que você é uma pessoa.", [
          { campo: "tokenTurnstile", codigo: "invalido" },
        ]);
      }

      // 6
      const url = new URL(req.url);
      const consulta = opcoes.consulta
        ? validar(opcoes.consulta, Object.fromEntries(url.searchParams))
        : undefined;
      const parametros = opcoes.parametros
        ? validar(opcoes.parametros, await contextoDoNext.params)
        : undefined;

      let corpo: unknown = undefined;
      let formulario: FormData | null = null;
      let corpoBruto: Uint8Array<ArrayBuffer> | null = null;
      if (opcoes.webhook) {
        corpoBruto = await lerBytes(req, maximoDoCorpo);
      }
      if (opcoes.multipart) {
        const bytes = corpoBruto ?? (await lerBytes(req, maximoDoCorpo));
        try {
          formulario = await new Response(bytes, {
            headers: { "content-type": req.headers.get("content-type") ?? "" },
          }).formData();
        } catch {
          throw new ErroDeRota("VALIDACAO", "Formulário inválido.", [
            { campo: "corpo", codigo: "invalid_type" },
          ]);
        }
      } else if (opcoes.corpo) {
        const bytes = corpoBruto ?? (await lerBytes(req, maximoDoCorpo));
        let bruto: unknown = undefined;
        if (bytes.byteLength > 0) {
          try {
            bruto = JSON.parse(new TextDecoder().decode(bytes));
          } catch {
            throw new ErroDeRota("VALIDACAO", "O corpo não é um JSON válido.", [
              { campo: "corpo", codigo: "invalid_json" },
            ]);
          }
        }
        corpo = validar(opcoes.corpo, bruto);
      }

      let chaveDeIdempotencia: string | null = null;
      if (opcoes.idempotente) {
        chaveDeIdempotencia = req.headers.get("idempotency-key");
        if (!chaveDeIdempotencia || !UUID.test(chaveDeIdempotencia)) {
          throw new ErroDeRota("VALIDACAO", "Falta o cabeçalho Idempotency-Key (UUID).", [
            { campo: "Idempotency-Key", codigo: "invalid_format" },
          ]);
        }
      }

      // 7
      const resultado = await handler({
        req,
        idRequisicao,
        ip,
        ctx: ctx as Argumentos<Pub, Sem, C, Q, P>["ctx"],
        corpo: corpo as Saida<C>,
        consulta: consulta as Saida<Q>,
        parametros: parametros as Saida<P>,
        formulario,
        chaveDeIdempotencia,
        corpoBruto,
      });

      // 8
      const resposta = responder(resultado, cabecalhos, d.urlPublica());
      status = resposta.status;
      return resposta;
    } catch (erro) {
      if (clienteDesistiu(req, erro)) {
        status = 499;
        codigo = "CLIENTE_DESISTIU";
        return new Response(null, { status, headers: cabecalhos });
      }
      const conhecido =
        erro instanceof ErroDeRota
          ? erro
          : erro instanceof ErroDeBanco
            ? erroDeRotaDoBanco(erro)
            : null;
      if (!conhecido) tipoDoErroInterno = erro instanceof Error ? erro.name : typeof erro;

      const final =
        conhecido ?? new ErroDeRota("ERRO_INTERNO", "Algo deu errado. Tente de novo em instantes.");
      for (const [nome, valor] of Object.entries(final.cabecalhos)) cabecalhos.set(nome, valor);
      status = final.status;
      codigo = final.codigo;
      return Response.json(
        {
          erro: {
            codigo: final.codigo,
            mensagem: final.message,
            ...(final.detalhes ? { detalhes: final.detalhes } : {}),
            idRequisicao,
          },
        },
        { status, headers: cabecalhos },
      );
    } finally {
      // 9
      try {
        d.registrarLog(
          serializarLog({
            nivel: status >= 500 ? "erro" : "info",
            idRequisicao,
            metodo: req.method.toUpperCase(),
            rota: rotaParaLog(req),
            status,
            ...(codigo ? { codigo } : {}),
            ...(tipoDoErroInterno ? { tipoDoErro: tipoDoErroInterno } : {}),
            ...(ctx ? { usuarioId: ctx.usuarioId, escritorioId: ctx.escritorioId } : {}),
            latenciaMs: Date.now() - inicio,
          }),
        );
      } catch {
        // o log nunca derruba a resposta
      }
    }
  };
}
