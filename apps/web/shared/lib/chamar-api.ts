import type {
  CodigoDeErro,
  Paginacao,
  RespostaDados,
  RespostaErro,
  RespostaLista,
} from "@/shared/contratos/v1";

export type DetalheDeErro = { campo: string; codigo: string };

export class ErroDeApi extends Error {
  readonly codigo: CodigoDeErro | "REDE";
  readonly status: number;
  readonly detalhes: DetalheDeErro[];
  readonly idRequisicao?: string | undefined;

  constructor(dados: {
    codigo: CodigoDeErro | "REDE";
    mensagem: string;
    status: number;
    detalhes?: DetalheDeErro[] | undefined;
    idRequisicao?: string | undefined;
  }) {
    super(dados.mensagem);
    this.name = "ErroDeApi";
    this.codigo = dados.codigo;
    this.status = dados.status;
    this.detalhes = dados.detalhes ?? [];
    this.idRequisicao = dados.idRequisicao;
  }
}

type Opcoes = {
  metodo?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | undefined;
  corpo?: unknown;
  formulario?: FormData | undefined;
  /** Cabeçalhos extras, como o Idempotency-Key do envio do aviso. */
  cabecalhos?: Record<string, string> | undefined;
  sinal?: AbortSignal | undefined;
};

const PREFIXO = "/api/v1/";

async function enviar(
  caminho: string,
  opcoes: Opcoes,
): Promise<{ status: number; corpo: unknown }> {
  if (!caminho.startsWith(PREFIXO)) {
    throw new Error(`A tela só chama ${PREFIXO}*, recebi ${caminho}`);
  }
  const cabecalhos = new Headers({ accept: "application/json" });
  for (const [nome, valor] of Object.entries(opcoes.cabecalhos ?? {})) cabecalhos.set(nome, valor);
  let corpo: BodyInit | null = null;
  if (opcoes.formulario) {
    corpo = opcoes.formulario;
  } else if (opcoes.corpo !== undefined) {
    cabecalhos.set("content-type", "application/json");
    corpo = JSON.stringify(opcoes.corpo);
  }

  let resposta: Response;
  try {
    resposta = await fetch(caminho, {
      method: opcoes.metodo ?? "GET",
      headers: cabecalhos,
      body: corpo,
      credentials: "same-origin",
      signal: opcoes.sinal ?? null,
    });
  } catch {
    throw new ErroDeApi({
      codigo: "REDE",
      mensagem: "Não conseguimos falar com o Conforma. Confira a internet e tente de novo.",
      status: 0,
    });
  }

  const texto = await resposta.text();
  let json: unknown;
  try {
    json = texto ? JSON.parse(texto) : undefined;
  } catch {
    json = undefined;
  }

  if (!resposta.ok) throw erroDoEnvelope(json, resposta.status);
  if (resposta.status !== 204 && json === undefined) throw erroDoEnvelope(undefined, 500);
  return { status: resposta.status, corpo: json };
}

function erroDoEnvelope(json: unknown, status: number): ErroDeApi {
  const erro = (json as Partial<RespostaErro> | undefined)?.erro;
  if (erro && typeof erro.codigo === "string") {
    return new ErroDeApi({
      codigo: erro.codigo,
      mensagem: erro.mensagem ?? "Algo deu errado. Tente de novo.",
      status,
      detalhes: erro.detalhes,
      idRequisicao: erro.idRequisicao,
    });
  }
  return new ErroDeApi({
    codigo: "ERRO_INTERNO",
    mensagem: "Algo deu errado. Tente de novo.",
    status,
  });
}

/** Chama a api/v1 e devolve o conteúdo de `dados` (ou nada, no 204). */
export async function chamarApi<T = void>(caminho: string, opcoes: Opcoes = {}): Promise<T> {
  const { status, corpo } = await enviar(caminho, opcoes);
  if (status === 204) return undefined as T;
  return (corpo as RespostaDados<T>).dados;
}

/** Como `chamarApi`, mas devolve também o status (a tela distingue 201 de 200). */
export async function chamarApiComStatus<T>(
  caminho: string,
  opcoes: Opcoes = {},
): Promise<{ status: number; dados: T }> {
  const { status, corpo } = await enviar(caminho, opcoes);
  return { status, dados: (corpo as RespostaDados<T>).dados };
}

export async function chamarApiLista<T>(
  caminho: string,
  opcoes: Opcoes = {},
): Promise<{ dados: T[]; paginacao: Paginacao }> {
  const { corpo } = await enviar(caminho, opcoes);
  const { dados, paginacao } = corpo as RespostaLista<T>;
  return { dados, paginacao };
}

/** O que mostrar à pessoa. O código do erro decide a ação; a mensagem é só para ler. */
export function mensagemParaPessoa(erro: unknown): string {
  if (!(erro instanceof ErroDeApi)) return "Algo deu errado. Tente de novo.";
  if (erro.codigo === "LIMITE") return "Muitas tentativas, tente de novo em instantes.";
  if (
    erro.codigo === "REGRA_DE_NEGOCIO" &&
    erro.detalhes.some((d) => d.codigo === "CONTA_SUSPENSA")
  ) {
    return "A conta está só para leitura (suspensa, cancelada ou com o teste vencido), então não dá para fazer isto agora. Veja o motivo em Configurações, na aba Plano.";
  }
  if (erro.status >= 500 && erro.idRequisicao) {
    return `${erro.message} Código para o suporte: ${erro.idRequisicao}.`;
  }
  return erro.message;
}
