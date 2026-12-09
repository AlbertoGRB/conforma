/**
 * Cliente da Evolution API v2, só com `fetch`. Não importa nada do Next nem do alias `@/`, então o web
 * e o worker usam o mesmo arquivo: cada um lê o ambiente do seu jeito e passa a URL e a chave.
 * Erro nunca leva telefone nem texto de mensagem: só o tipo e o status HTTP.
 */
import type { CanalWhatsApp, TipoErroDoCanal } from "@conforma/dominio/mensagem";

export const TIMEOUT_EVOLUTION_MS = 10_000;
const VALIDADE_DO_QR_MS = 40_000;
const TENTATIVAS_DO_QR = 3;
const ESPERA_ENTRE_TENTATIVAS_DO_QR_MS = 1500;
const EVENTOS_DO_WEBHOOK = ["CONNECTION_UPDATE", "MESSAGES_UPSERT", "MESSAGES_UPDATE"];

export class ErroEvolution extends Error {
  readonly tipo: TipoErroDoCanal;
  readonly status: number | undefined;
  constructor(tipo: TipoErroDoCanal, status?: number) {
    super(`evolution: ${tipo}${status ? ` (${status})` : ""}`);
    this.name = "ErroEvolution";
    this.tipo = tipo;
    this.status = status;
  }
}

export type OpcoesDoCanalEvolution = {
  /** Endereço da Evolution na rede privada do Railway. */
  url: string;
  /** Chave global (AUTHENTICATION_API_KEY da Evolution). */
  chaveApi: string;
  fetcher?: typeof fetch;
  agora?: () => Date;
  esperar?: (ms: number) => Promise<void>;
};

type Corpo = Record<string, unknown>;

function tipoDoStatus(status: number): TipoErroDoCanal {
  if (status === 401 || status === 403) return "nao_autorizado";
  if (status === 404) return "nao_encontrado";
  if (status >= 500) return "indisponivel";
  return "recusado";
}

export function criarCanalEvolution(opcoes: OpcoesDoCanalEvolution): CanalWhatsApp {
  const base = opcoes.url.replace(/\/+$/, "");
  const fetcher = opcoes.fetcher ?? fetch;
  const agora = opcoes.agora ?? (() => new Date());
  const esperar = opcoes.esperar ?? ((ms: number) => new Promise<void>((ok) => setTimeout(ok, ms)));

  async function chamar(
    metodo: "GET" | "POST" | "DELETE",
    caminho: string,
    corpo?: Corpo,
  ): Promise<{ status: number; json: Corpo }> {
    let resposta: Response;
    try {
      resposta = await fetcher(`${base}${caminho}`, {
        method: metodo,
        headers: { apikey: opcoes.chaveApi, "content-type": "application/json" },
        ...(corpo ? { body: JSON.stringify(corpo) } : {}),
        signal: AbortSignal.timeout(TIMEOUT_EVOLUTION_MS),
      });
    } catch {
      throw new ErroEvolution("indisponivel");
    }
    if (!resposta.ok) throw new ErroEvolution(tipoDoStatus(resposta.status), resposta.status);
    let json: Corpo = {};
    try {
      json = (await resposta.json()) as Corpo;
    } catch {
      // corpo vazio ou fora do JSON: os campos que faltarem viram erro mais adiante
    }
    return { status: resposta.status, json };
  }

  const texto = (valor: unknown): string | null =>
    typeof valor === "string" && valor.length > 0 ? valor : null;
  const objeto = (valor: unknown): Corpo =>
    valor && typeof valor === "object" ? (valor as Corpo) : {};

  return {
    async criarInstancia(nome, webhook) {
      const { json } = await chamar("POST", "/instance/create", {
        instanceName: nome,
        integration: "WHATSAPP-BAILEYS",
        qrcode: false,
        rejectCall: false,
        groupsIgnore: true,
        alwaysOnline: false,
        readMessages: false,
        readStatus: false,
        syncFullHistory: false,
        webhook: {
          url: webhook.url,
          byEvents: false,
          base64: false,
          headers: { "x-conforma-token": webhook.segredo, "content-type": "application/json" },
          events: EVENTOS_DO_WEBHOOK,
        },
      });
      // A v2 devolve `hash` como texto; a v1 devolvia { apikey }.
      const token = texto(json["hash"]) ?? texto(objeto(json["hash"])["apikey"]);
      if (!token) throw new ErroEvolution("recusado");
      return { token };
    },

    async qrCode(instancia) {
      for (let tentativa = 1; tentativa <= TENTATIVAS_DO_QR; tentativa++) {
        const { json } = await chamar("GET", `/instance/connect/${encodeURIComponent(instancia)}`);
        if (texto(objeto(json["instance"])["state"]) === "open") return { conectado: true };
        const bruto = texto(json["base64"]);
        // A tela usa o valor direto em <img src>: sempre data:image/png;base64,...
        const qr = bruto && (bruto.startsWith("data:") ? bruto : `data:image/png;base64,${bruto}`);
        if (qr) {
          return { qr, expiraEm: new Date(agora().getTime() + VALIDADE_DO_QR_MS).toISOString() };
        }
        if (tentativa < TENTATIVAS_DO_QR) await esperar(ESPERA_ENTRE_TENTATIVAS_DO_QR_MS);
      }
      throw new ErroEvolution("indisponivel");
    },

    async situacao(instancia) {
      try {
        const { json } = await chamar(
          "GET",
          `/instance/connectionState/${encodeURIComponent(instancia)}`,
        );
        const estado = texto(objeto(json["instance"])["state"]);
        if (estado === "open") return "conectado";
        if (estado === "connecting") return "aguardando_qr";
        return "desconectado";
      } catch (erro) {
        if (erro instanceof ErroEvolution && erro.tipo === "nao_encontrado") return "desconectado";
        throw erro;
      }
    },

    async enviarTexto(instancia, telefoneE164, mensagem) {
      const { json } = await chamar("POST", `/message/sendText/${encodeURIComponent(instancia)}`, {
        number: telefoneE164.replace(/\D/g, ""),
        text: mensagem,
      });
      const idMensagem = texto(objeto(json["key"])["id"]);
      if (!idMensagem) throw new ErroEvolution("recusado");
      return { idMensagem };
    },

    async desconectar(instancia) {
      const nome = encodeURIComponent(instancia);
      // Já desconectada ou desconhecida não é erro; o que importa é a instância sumir da Evolution.
      for (const caminho of [`/instance/logout/${nome}`, `/instance/delete/${nome}`]) {
        try {
          await chamar("DELETE", caminho);
        } catch (erro) {
          const tolerado =
            erro instanceof ErroEvolution &&
            (erro.tipo === "nao_encontrado" ||
              (erro.tipo === "recusado" && caminho.includes("logout")));
          if (!tolerado) throw erro;
        }
      }
    },
  };
}
