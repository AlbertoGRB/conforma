import type { CanalWhatsApp } from "@conforma/dominio/mensagem";
import type {
  CamposDeConfig,
  ConfigLinha,
  DependenciasDaWhatsapp,
  MensagemDeTeste,
  MensagemLinha,
} from "../portas";

type Instancia = { instancia: string; situacao: ConfigLinha["situacao"]; segredo: string };

export type FalsasDaWhatsapp = DependenciasDaWhatsapp & {
  estado: {
    configuracoes: Map<string, ConfigLinha>;
    instancias: Map<string, Instancia>;
    mensagens: (MensagemLinha & { escritorioId: string; texto: string })[];
    testes: MensagemDeTeste[];
    fila: { fila: string; mensagem: Record<string, unknown> }[];
    enviadasHoje: Map<string, number>;
    desconectadas: string[];
    instanciasCriadas: { nome: string; url: string; segredo: string }[];
    /** Liga para a Evolution responder "fora do ar" em toda chamada. */
    evolutionForaDoAr: boolean;
    filaForaDoAr: boolean;
    /** O que `qrCode` devolve. */
    qr: "codigo" | "conectado";
  };
};

export const PADRAO: ConfigLinha = {
  situacao: "desconectado",
  numeroMascarado: null,
  tetoDiario: 150,
  janelaInicio: "08:00",
  janelaFim: "20:00",
  respostaAutomatica: "Resposta padrão do teste.",
  canalAtendimento: null,
};

export const SEGREDO_DO_DESTINO = "segredo-do-destino-so-de-teste";

class ForaDoAr extends Error {
  constructor() {
    super("evolution: indisponivel");
    this.name = "ErroEvolution";
  }
}

/** A Evolution e o banco do módulo em memória, sem rede. */
export function criarFalsasDaWhatsapp(): FalsasDaWhatsapp {
  const estado: FalsasDaWhatsapp["estado"] = {
    configuracoes: new Map(),
    instancias: new Map(),
    mensagens: [],
    testes: [],
    fila: [],
    enviadasHoje: new Map(),
    desconectadas: [],
    instanciasCriadas: [],
    evolutionForaDoAr: false,
    filaForaDoAr: false,
    qr: "codigo",
  };
  let sequenciaDoNome = 0;
  let sequenciaDoSegredo = 0;
  const viva = () => {
    if (estado.evolutionForaDoAr) throw new ForaDoAr();
  };

  const canal: CanalWhatsApp = {
    async criarInstancia(nome, webhook) {
      viva();
      estado.instanciasCriadas.push({ nome, url: webhook.url, segredo: webhook.segredo });
      return { token: "token-da-instancia" };
    },
    async qrCode() {
      viva();
      return estado.qr === "conectado"
        ? { conectado: true }
        : { qr: "data:image/png;base64,QUJD", expiraEm: "2026-11-24T12:00:40.000Z" };
    },
    async situacao() {
      viva();
      return "conectado";
    },
    async enviarTexto() {
      viva();
      return { idMensagem: "ID-EXTERNO" };
    },
    async desconectar(instancia) {
      viva();
      estado.desconectadas.push(instancia);
    },
  };

  return {
    estado,
    canal,
    novoNomeDeInstancia: () => `conforma-${String(++sequenciaDoNome).padStart(16, "a")}`,
    novoSegredo: () => `segredo-de-teste-${++sequenciaDoSegredo}`,
    segredoDoDestino: SEGREDO_DO_DESTINO,
    filas: {
      async enviar(fila, mensagem) {
        if (estado.filaForaDoAr) throw new Error("fila fora do ar");
        estado.fila.push({ fila, mensagem });
      },
    },
    repositorio: {
      async configuracao(escritorioId) {
        return estado.configuracoes.get(escritorioId) ?? null;
      },
      async atualizarConfiguracao(escritorioId, campos: CamposDeConfig) {
        const atual = estado.configuracoes.get(escritorioId);
        if (!atual) return null;
        const novo = { ...atual, ...campos };
        estado.configuracoes.set(escritorioId, novo);
        return novo;
      },
      async mensagens(escritorioId, filtros) {
        const todas = estado.mensagens.filter(
          (m) =>
            m.escritorioId === escritorioId &&
            (!filtros.canal || m.canal === filtros.canal) &&
            (!filtros.situacao || m.situacao === filtros.situacao) &&
            (!filtros.tipo || m.tipo === filtros.tipo),
        );
        const de = (filtros.pagina - 1) * filtros.porPagina;
        return {
          itens: todas.slice(de, de + filtros.porPagina).map((m) => ({
            id: m.id,
            tipo: m.tipo,
            canal: m.canal,
            destinoMascarado: m.destinoMascarado,
            situacao: m.situacao,
            criadaEm: m.criadaEm,
            enviadaEm: m.enviadaEm,
          })),
          total: todas.length,
        };
      },
      async instancia(escritorioId) {
        const i = estado.instancias.get(escritorioId);
        const c = estado.configuracoes.get(escritorioId);
        return i && c ? { instancia: i.instancia, situacao: c.situacao } : null;
      },
      async prepararInstancia({ escritorioId, instancia, segredo }) {
        estado.instancias.set(escritorioId, { instancia, situacao: "aguardando_qr", segredo });
        estado.configuracoes.set(escritorioId, {
          ...(estado.configuracoes.get(escritorioId) ?? PADRAO),
          situacao: "aguardando_qr",
          numeroMascarado: null,
        });
      },
      async limparInstancia(escritorioId) {
        estado.instancias.delete(escritorioId);
        const atual = estado.configuracoes.get(escritorioId);
        if (atual) {
          estado.configuracoes.set(escritorioId, {
            ...atual,
            situacao: "desconectado",
            numeroMascarado: null,
          });
        }
      },
      async enviadasNoDia(escritorioId) {
        return estado.enviadasHoje.get(escritorioId) ?? 0;
      },
      async gravarTeste(escritorioId, mensagem) {
        estado.testes.push(mensagem);
        const id = `00000000-0000-4000-8000-${String(estado.testes.length).padStart(12, "0")}`;
        estado.mensagens.push({
          id,
          escritorioId,
          tipo: "teste",
          canal: "whatsapp",
          destinoMascarado: mensagem.destinoMascarado,
          situacao: "na_fila",
          criadaEm: "2026-11-24T12:00:00.000Z",
          enviadaEm: null,
          texto: mensagem.texto,
        });
        return id;
      },
      async segredoDaInstancia(nome) {
        for (const [escritorioId, i] of estado.instancias) {
          if (i.instancia === nome) {
            return {
              escritorioId,
              segredo: JSON.parse(i.segredo).segredo ?? i.segredo,
            };
          }
        }
        return null;
      },
    },
  };
}
