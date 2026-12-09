import type { CanalWhatsApp } from "@conforma/dominio/mensagem";
import type { SituacaoConta } from "@conforma/dominio/plano";
import type { MensagemDaFila, NomeFila, PortaFila } from "../../fila.ts";
import type {
  CamposDaMensagem,
  CamposDoNumero,
  ConfigDoNumero,
  ContatoDoBanco,
  DependenciasDeMensagens,
  EnviadorDeEmail,
  LinhaDeMensagem,
  RepositorioMensagens,
} from "../portas.ts";

export const ESCRITORIO = "11111111-1111-4111-8111-111111111111";
export const OUTRO_ESCRITORIO = "22222222-2222-4222-8222-222222222222";
export const DONO = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
export const SEGREDO_DO_DESTINO = "segredo-do-destino-so-de-teste";

let sequencia = 0;
export const novoId = () => `00000000-0000-4000-8000-${String(++sequencia).padStart(12, "0")}`;

export class Relogio {
  agora: Date;
  constructor(inicio: Date) {
    this.agora = inicio;
  }
  avancar(segundos: number) {
    this.agora = new Date(this.agora.getTime() + segundos * 1000);
  }
  ler = () => new Date(this.agora);
}

export type EstadoDoFalso = {
  mensagens: LinhaDeMensagem[];
  idsExternos: Map<string, string>;
  contatos: Map<string, ContatoDoBanco & { escritorioId: string }>;
  emailsDosMembros: Map<string, string>;
  /** O que cada pessoa ligou no resumo da manhã (013). */
  canaisDoResumo: Map<string, { email: string | null; telefone: string | null }>;
  donos: string[];
  situacoesDaConta: Map<string, SituacaoConta>;
  numeros: Map<string, ConfigDoNumero>;
  textosApagados: number;
  /** Os `dias` de cada chamada de `limparArquivoDasFilas`. */
  limpezasDoArquivo: number[];
};

export function numeroConectado(sobrescrever: Partial<ConfigDoNumero> = {}): ConfigDoNumero {
  return {
    escritorioId: ESCRITORIO,
    instancia: "conforma-aaaa",
    situacao: "conectado",
    numeroMascarado: "+55 11 9••••-0000",
    tetoDiario: 150,
    janelaInicio: "08:00",
    janelaFim: "20:00",
    respostaAutomatica: "Este número só envia avisos.",
    canalAtendimento: "(11) 3000-0000",
    caiuEm: null,
    alertadoEm: null,
    atualizadoEm: new Date("2026-11-25T00:00:00Z"),
    ...sobrescrever,
  };
}

export function criarRepositorioEmMemoria(relogio: Relogio) {
  const estado: EstadoDoFalso = {
    mensagens: [],
    idsExternos: new Map(),
    contatos: new Map(),
    emailsDosMembros: new Map(),
    canaisDoResumo: new Map(),
    donos: [DONO],
    situacoesDaConta: new Map(),
    numeros: new Map(),
    textosApagados: 0,
    limpezasDoArquivo: [],
  };
  const dentro = (d: Date | null, de: Date, ate: Date) => d !== null && d >= de && d < ate;
  const noWhatsapp = (m: LinhaDeMensagem) =>
    m.canal === "whatsapp" && ["na_fila", "enviada", "entregue", "lida"].includes(m.situacao);

  const repo: RepositorioMensagens = {
    async gravar(nova) {
      const linha: LinhaDeMensagem = {
        ...nova,
        id: novoId(),
        criadaEm: relogio.ler(),
        enviadaEm: null,
      };
      estado.mensagens.push(linha);
      return { ...linha };
    },
    async obter(id) {
      const linha = estado.mensagens.find((m) => m.id === id);
      return linha ? { ...linha } : null;
    },
    async atualizar(id, campos: CamposDaMensagem) {
      const linha = estado.mensagens.find((m) => m.id === id);
      if (!linha) return;
      const { idExterno, ...resto } = campos;
      Object.assign(linha, resto);
      if (idExterno) estado.idsExternos.set(id, idExterno);
    },
    async existeIgualAnterior(m) {
      const desde = m.criadaEm.getTime() - 24 * 3600 * 1000;
      return estado.mensagens.some(
        (o) =>
          o.id !== m.id &&
          o.escritorioId === m.escritorioId &&
          o.destinoHash === m.destinoHash &&
          o.chaveDeduplicacao === m.chaveDeduplicacao &&
          o.criadaEm.getTime() >= desde &&
          !["descartada", "falhou"].includes(o.situacao) &&
          (o.criadaEm < m.criadaEm ||
            (o.criadaEm.getTime() === m.criadaEm.getTime() && o.id < m.id)),
      );
    },
    async existeResposta(escritorioId, destinoHash, chave, desde) {
      return estado.mensagens.some(
        (o) =>
          o.escritorioId === escritorioId &&
          o.destinoHash === destinoHash &&
          o.chaveDeduplicacao === chave &&
          o.criadaEm >= desde &&
          o.situacao !== "descartada",
      );
    },
    async porIdExterno(escritorioId, idExterno) {
      for (const [id, externo] of estado.idsExternos) {
        const linha = estado.mensagens.find((m) => m.id === id);
        if (externo === idExterno && linha?.escritorioId === escritorioId) return { ...linha };
      }
      return null;
    },
    async contato(escritorioId, contatoId) {
      const c = estado.contatos.get(contatoId);
      return c && c.escritorioId === escritorioId ? { ...c } : null;
    },
    async emailDoMembro(_escritorioId, usuarioId) {
      return estado.emailsDosMembros.get(usuarioId) ?? null;
    },
    async canaisDoResumo(_escritorioId, usuarioId) {
      return estado.canaisDoResumo.get(usuarioId) ?? null;
    },
    async donosDoEscritorio() {
      return [...estado.donos];
    },
    async situacaoDaConta(escritorioId) {
      return estado.situacoesDaConta.get(escritorioId) ?? null;
    },
    async configuracao(escritorioId) {
      const n = estado.numeros.get(escritorioId);
      return n ? { ...n } : null;
    },
    async configuracaoDaInstancia(instancia) {
      const n = [...estado.numeros.values()].find((c) => c.instancia === instancia);
      return n ? { ...n } : null;
    },
    async numerosParaConferir() {
      return [...estado.numeros.values()]
        .filter((n) => n.situacao !== "desconectado")
        .map((n) => ({ ...n }));
    },
    async atualizarNumero(escritorioId, campos: CamposDoNumero) {
      const n = estado.numeros.get(escritorioId);
      if (n) Object.assign(n, campos);
    },
    async reservadasNoDia(escritorioId, de, ate) {
      return estado.mensagens.filter(
        (m) => m.escritorioId === escritorioId && noWhatsapp(m) && dentro(m.agendadaPara, de, ate),
      ).length;
    },
    async enviadasNoDia(escritorioId, de, ate) {
      return estado.mensagens.filter(
        (m) =>
          m.escritorioId === escritorioId &&
          m.canal === "whatsapp" &&
          ["enviada", "entregue", "lida"].includes(m.situacao) &&
          dentro(m.enviadaEm, de, ate),
      ).length;
    },
    async ultimaReserva(escritorioId) {
      const datas = estado.mensagens
        .filter((m) => m.escritorioId === escritorioId && noWhatsapp(m))
        .map((m) => m.enviadaEm ?? m.agendadaPara);
      return datas.length ? new Date(Math.max(...datas.map((d) => d.getTime()))) : null;
    },
    async ultimoEnvio(escritorioId) {
      const datas = estado.mensagens
        .filter((m) => m.escritorioId === escritorioId && m.canal === "whatsapp" && m.enviadaEm)
        .map((m) => m.enviadaEm as Date);
      return datas.length ? new Date(Math.max(...datas.map((d) => d.getTime()))) : null;
    },
    async limparArquivoDasFilas(dias) {
      estado.limpezasDoArquivo.push(dias);
      return 0;
    },
    async apagarTextoAntigo() {
      estado.textosApagados++;
      return 0;
    },
  };
  return { repo, estado };
}

type ItemDaFila = {
  id: number;
  fila: NomeFila;
  mensagem: Record<string, unknown>;
  visivelEm: number;
};

/** Fila em memória com relógio: `ler` só devolve o que já passou do atraso. */
export function criarFilaEmMemoria(relogio: Relogio) {
  const itens: ItemDaFila[] = [];
  let proximo = 1;
  const retirar = (id: number) => {
    const posicao = itens.findIndex((i) => i.id === id);
    if (posicao >= 0) itens.splice(posicao, 1);
  };
  const fila: PortaFila & { itens: ItemDaFila[] } = {
    itens,
    async enviar(nome, mensagem, atraso = 0) {
      const id = proximo++;
      itens.push({ id, fila: nome, mensagem, visivelEm: relogio.agora.getTime() + atraso * 1000 });
      return id;
    },
    async ler(nome, _visibilidade, quantidade): Promise<MensagemDaFila[]> {
      return itens
        .filter((i) => i.fila === nome && i.visivelEm <= relogio.agora.getTime())
        .slice(0, quantidade)
        .map((i) => ({
          id: i.id,
          tentativas: 1,
          enfileiradaEm: relogio.agora.toISOString(),
          mensagem: i.mensagem,
        }));
    },
    async apagar(_nome, id) {
      retirar(id);
    },
    async arquivar(_nome, id) {
      retirar(id);
    },
    async adiar(_nome, id, segundos) {
      const item = itens.find((i) => i.id === id);
      if (item) item.visivelEm = relogio.agora.getTime() + segundos * 1000;
    },
  };
  return fila;
}

export type EnvioDeWhatsapp = { instancia: string; telefone: string; texto: string };

export function criarCanalFalso() {
  const enviados: EnvioDeWhatsapp[] = [];
  const estado = {
    falhaNoEnvio: null as Error | null,
    situacao: "conectado" as "conectado" | "desconectado" | "aguardando_qr",
    falhaNaSituacao: null as Error | null,
  };
  const canal: CanalWhatsApp = {
    async criarInstancia() {
      return { token: "token" };
    },
    async qrCode() {
      return { conectado: true };
    },
    async situacao() {
      if (estado.falhaNaSituacao) throw estado.falhaNaSituacao;
      return estado.situacao;
    },
    async enviarTexto(instancia, telefone, texto) {
      if (estado.falhaNoEnvio) throw estado.falhaNoEnvio;
      enviados.push({ instancia, telefone, texto });
      return { idMensagem: `ext-${enviados.length}` };
    },
    async desconectar() {},
  };
  return { canal, enviados, estado };
}

export function criarEmailFalso() {
  const enviados: { para: string; assunto: string; texto: string }[] = [];
  const estado = { falha: null as Error | null };
  const email: EnviadorDeEmail = {
    async enviar(e) {
      if (estado.falha) throw estado.falha;
      enviados.push(e);
    },
  };
  return { email, enviados, estado };
}

/** Tudo em memória, com o relógio do teste. O sorteio do intervalo repete uma sequência fixa. */
export function montarFalsos(inicio = "2026-11-25T13:00:00Z") {
  const relogio = new Relogio(new Date(inicio));
  const { repo, estado } = criarRepositorioEmMemoria(relogio);
  const fila = criarFilaEmMemoria(relogio);
  const whatsapp = criarCanalFalso();
  const email = criarEmailFalso();
  const linhasDeLog: string[] = [];
  let sorteio = 0;
  const dependencias: DependenciasDeMensagens = {
    repo,
    canal: () => whatsapp.canal,
    email: () => email.email,
    aleatorio: () => [0, 0.99, 0.5, 0.1, 0.9][sorteio++ % 5] ?? 0,
    segredoDoDestino: SEGREDO_DO_DESTINO,
  };
  const log = (evento: string, campos: Record<string, unknown> = {}) => {
    linhasDeLog.push(JSON.stringify({ evento, ...campos }));
  };
  return { relogio, repo, estado, fila, whatsapp, email, dependencias, linhasDeLog, log };
}
