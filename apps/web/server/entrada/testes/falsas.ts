import { criarCaixaCloudflare } from "@/adapters/caixa-entrada/cloudflare";
import type { MotivoQuarentena } from "@/shared/contratos/v1-entrada";
import { ErroDeBanco } from "../../erros";
import type { Falsas } from "../../testes/falsas";
import type {
  ConfigLinha,
  DependenciasDaEntrada,
  LinkLinha,
  LoteLinha,
  LoteRecebido,
  QuarentenaLinha,
} from "../portas";

export const SEGREDO_DO_EMAIL = "segredo-so-de-teste-do-email";
export const DOMINIO_DO_EMAIL = "exemplo.test";

type NotaFalsa = {
  id: string;
  escritorioId: string;
  caminhoXml: string | null;
  xmlApagado: boolean;
};

export type FalsasDaEntrada = DependenciasDaEntrada & {
  dados: {
    lotes: (LoteLinha & { escritorioId: string; criadoPor: string | null; liberacaoDe?: string })[];
    quarentena: (QuarentenaLinha & { escritorioId: string })[];
    configs: Map<string, ConfigLinha>;
    links: (LinkLinha & { escritorioId: string; tokenHash: string; criadoPor: string })[];
    notas: NotaFalsa[];
    /** Mensagens que foram para a fila `lotes`. */
    filaDeLotes: { loteId: string; idRequisicao: string }[];
    lotesRecebidos: LoteRecebido[];
    /** `<escritório>:<hash do Message-ID>` já aceitos. */
    emailsRecebidos: Set<string>;
    /** Quem baixou o XML de qual nota (a trilha). */
    trilhaDeXml: { usuarioId: string; notaId: string }[];
    notasDoMesPeloEmail: number;
  };
  /** Arquivos do Storage: caminho para tipo e bytes. */
  armazenados: Map<string, { tipo: string; bytes: Uint8Array }>;
  urlsAssinadas: { caminho: string; segundos: number }[];
};

let sequencia = 0;
const novoId = () => `00000000-0000-4000-8000-${String(900000 + ++sequencia).padStart(12, "0")}`;

/** Entrada em memória, sem banco, sem Storage e sem rede; a caixa de e-mail é a de verdade, com segredo e relógio de teste. */
export function criarFalsasDaEntrada(base: Falsas): FalsasDaEntrada {
  const dados: FalsasDaEntrada["dados"] = {
    lotes: [],
    quarentena: [],
    configs: new Map(),
    links: [],
    notas: [],
    filaDeLotes: [],
    lotesRecebidos: [],
    emailsRecebidos: new Set(),
    trilhaDeXml: [],
    notasDoMesPeloEmail: 0,
  };
  const armazenados: FalsasDaEntrada["armazenados"] = new Map();
  const urlsAssinadas: FalsasDaEntrada["urlsAssinadas"] = [];

  const falsas: FalsasDaEntrada = {
    dados,
    armazenados,
    urlsAssinadas,
    dominioDoEmail: () => DOMINIO_DO_EMAIL,
    caixa: criarCaixaCloudflare({ segredo: () => SEGREDO_DO_EMAIL, agora: () => base.agora() }),
    entrada: {
      abrirLote: async (escritorioId, usuarioId) => {
        const lote = {
          id: novoId(),
          escritorioId,
          criadoPor: usuarioId,
          origem: "upload" as const,
          situacao: "aguardando_envio" as const,
          recebidos: 0,
          lidas: 0,
          duplicadas: 0,
          quarentena: 0,
          clientesNovos: 0,
          recebidas: 0,
          erro: null,
          criadoEm: base.agora().toISOString(),
          concluidoEm: null,
        };
        dados.lotes.push(lote);
        return lote;
      },
      listarLotes: async (escritorioId, pagina, porPagina) => {
        const todos = dados.lotes.filter((l) => l.escritorioId === escritorioId);
        const inicio = (pagina - 1) * porPagina;
        return { itens: todos.slice(inicio, inicio + porPagina), total: todos.length };
      },
      obterLote: async (escritorioId, id) =>
        dados.lotes.find((l) => l.escritorioId === escritorioId && l.id === id) ?? null,
      motivosDaQuarentena: async (escritorioId, loteIds) => {
        const mapa = new Map<string, Partial<Record<MotivoQuarentena, number>>>();
        for (const q of dados.quarentena) {
          if (q.escritorioId !== escritorioId || !q.loteId || !loteIds.includes(q.loteId)) continue;
          const atual = mapa.get(q.loteId) ?? {};
          atual[q.motivo] = (atual[q.motivo] ?? 0) + 1;
          mapa.set(q.loteId, atual);
        }
        return mapa;
      },

      listarQuarentena: async (escritorioId, { motivo, pagina, porPagina }) => {
        const todos = dados.quarentena
          .filter((q) => q.escritorioId === escritorioId && !q.resolvidoEm)
          .filter((q) => !motivo || q.motivo === motivo);
        const inicio = (pagina - 1) * porPagina;
        return { itens: todos.slice(inicio, inicio + porPagina), total: todos.length };
      },
      obterQuarentena: async (escritorioId, id) =>
        dados.quarentena.find((q) => q.escritorioId === escritorioId && q.id === id) ?? null,
      descartarQuarentena: async (escritorioId, id, _usuarioId, quando) => {
        const item = dados.quarentena.find(
          (q) => q.escritorioId === escritorioId && q.id === id && !q.resolvidoEm,
        );
        if (!item) return false;
        item.resolvidoEm = quando.toISOString();
        return true;
      },
      liberarQuarentena: async (id, novoLoteId, idRequisicao) => {
        const item = dados.quarentena.find((q) => q.id === id);
        if (!item || item.escritorioId !== base.estado.escritorioId) return null;
        if (item.resolvidoEm) throw new ErroDeBanco("regra");
        item.resolvidoEm = base.agora().toISOString();
        dados.lotes.push({
          id: novoLoteId,
          escritorioId: item.escritorioId,
          criadoPor: base.estado.usuario?.id ?? null,
          origem: item.origem,
          situacao: "na_fila",
          recebidos: 0,
          lidas: 0,
          duplicadas: 0,
          quarentena: 0,
          clientesNovos: 0,
          recebidas: 0,
          erro: null,
          criadoEm: base.agora().toISOString(),
          concluidoEm: null,
          liberacaoDe: id,
        });
        dados.filaDeLotes.push({ loteId: novoLoteId, idRequisicao });
        return novoLoteId;
      },

      obterConfig: async (escritorioId) => dados.configs.get(escritorioId) ?? null,
      atualizarConfig: async (escritorioId, campos) => {
        const atual = dados.configs.get(escritorioId);
        if (!atual) return null;
        Object.assign(atual, campos);
        return atual;
      },
      trocarApelido: async (escritorioId, baseDoApelido) => {
        const atual = dados.configs.get(escritorioId);
        if (!atual) throw new ErroDeBanco("permissao");
        atual.apelido = `${baseDoApelido ?? "escritorio"}-${String(++sequencia).padStart(4, "0")}`;
        return atual.apelido;
      },
      notasDoMesPeloEmail: async () => dados.notasDoMesPeloEmail,

      linksDoCliente: async (escritorioId, clienteId) =>
        dados.links.filter((l) => l.escritorioId === escritorioId && l.clienteId === clienteId),
      criarLink: async (entrada) => {
        const link = {
          id: novoId(),
          escritorioId: entrada.escritorioId,
          clienteId: entrada.clienteId,
          tokenHash: entrada.tokenHash,
          criadoPor: entrada.criadoPor,
          expiraEm: entrada.expiraEm.toISOString(),
          revogadoEm: null,
          criadoEm: base.agora().toISOString(),
        };
        dados.links.push(link);
        return link;
      },
      revogarLink: async (escritorioId, id, quando) => {
        const link = dados.links.find(
          (l) => l.escritorioId === escritorioId && l.id === id && !l.revogadoEm,
        );
        if (!link) return false;
        link.revogadoEm = quando.toISOString();
        return true;
      },

      caminhoDoXml: async (notaId) => {
        const nota = dados.notas.find((n) => n.id === notaId);
        const papel = base.estado.papel;
        if (
          !nota ||
          nota.escritorioId !== base.estado.escritorioId ||
          (papel !== "dono" && papel !== "analista")
        ) {
          return null;
        }
        if (nota.xmlApagado || !nota.caminhoXml) throw new ErroDeBanco("regra");
        dados.trilhaDeXml.push({ usuarioId: base.estado.usuario!.id, notaId });
        return nota.caminhoXml;
      },
    },
    servidor: {
      enviarLote: async (loteId, escritorioId, idRequisicao) => {
        const lote = dados.lotes.find(
          (l) =>
            l.id === loteId &&
            l.escritorioId === escritorioId &&
            l.origem === "upload" &&
            l.situacao === "aguardando_envio",
        );
        if (!lote) return false;
        lote.situacao = "na_fila";
        dados.filaDeLotes.push({ loteId, idRequisicao });
        return true;
      },
      receberLote: async (lote) => {
        const chave = lote.idMensagemHash ? `${lote.escritorioId}:${lote.idMensagemHash}` : null;
        if (chave && dados.emailsRecebidos.has(chave)) return false;
        if (chave) dados.emailsRecebidos.add(chave);
        dados.lotesRecebidos.push(lote);
        dados.filaDeLotes.push({ loteId: lote.loteId, idRequisicao: lote.idRequisicao });
        return true;
      },
      emailJaRecebido: async (escritorioId, idMensagemHash) =>
        dados.emailsRecebidos.has(`${escritorioId}:${idMensagemHash}`),
      escritorioPorApelido: async (apelido) => {
        for (const [escritorioId, config] of dados.configs) {
          if (config.apelido === apelido) return { escritorioId, emailLigado: config.emailLigado };
        }
        return null;
      },
      linkPorHash: async (tokenHash) => {
        const link = dados.links.find((l) => l.tokenHash === tokenHash);
        if (!link) return null;
        const escritorio = base.dados.escritorios.find((e) => e.id === link.escritorioId);
        return {
          id: link.id,
          escritorioId: link.escritorioId,
          clienteId: link.clienteId,
          expiraEm: link.expiraEm,
          revogadoEm: link.revogadoEm,
          escritorioNome: escritorio?.nomeFantasia ?? escritorio?.nome ?? "Escritório",
          logoCaminho: escritorio?.logoCaminho ?? null,
        };
      },
    },
    armazenamento: {
      urlDeEnvio: async (caminho) => `https://armazenamento.test/upload/${caminho}`,
      guardar: async (caminho, conteudo, tipo) => {
        armazenados.set(caminho, { tipo, bytes: conteudo });
      },
      copiar: async (de, para) => {
        const original = armazenados.get(de);
        if (!original) throw new Error("origem inexistente");
        armazenados.set(para, original);
      },
      remover: async (caminhos) => {
        for (const caminho of caminhos) armazenados.delete(caminho);
      },
      urlDoXml: async (caminho, segundos) => {
        urlsAssinadas.push({ caminho, segundos });
        return `https://armazenamento.test/xml/${caminho}?assinatura=${segundos}`;
      },
      urlDoLogo: async (caminho) => `https://armazenamento.test/logo/${caminho}`,
    },
  };
  return falsas;
}
