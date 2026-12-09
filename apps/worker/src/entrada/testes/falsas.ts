import { writeFile } from "node:fs/promises";
import type { ErroTemporario } from "../../fila.ts";
import type {
  ArmazenamentoDoWorker,
  AssinaturaDaNota,
  ClienteDoXml,
  ItemDeQuarentena,
  LoteParaLer,
  NotaParaGravar,
  RepositorioDeEntrada,
  ResumoDoLote,
} from "../portas.ts";

export const ESCRITORIO = "11111111-1111-4111-8111-111111111111";

type NotaGuardada = NotaParaGravar & { id: string; situacaoFinal: string };

export type RepositorioFalso = RepositorioDeEntrada & {
  lotes: Map<string, LoteParaLer & { resumo: ResumoDoLote; erro: string | null }>;
  /** CNPJ para id do cliente. */
  clientes: Map<string, string>;
  clientesNovos: ClienteDoXml[];
  notas: Map<string, NotaGuardada>;
  quarentena: ItemDeQuarentena[];
  assinaturas: Map<string, AssinaturaDaNota>;
  analises: { notaId: string; idRequisicao: string }[];
  /** Quando o resumo do lote ficou pronto (`concluir`), em ms do relógio real. */
  concluidoEm: Map<string, number>;
  /** Cancelamento que chegou antes da nota. */
  cancelamentosPendentes: Set<string>;
  falhaTemporaria: ErroTemporario | null;
};

let sequencia = 0;
const novoId = () => `00000000-0000-4000-8000-${String(700000 + ++sequencia).padStart(12, "0")}`;

export function criarRepositorioFalso(
  lotes: (LoteParaLer & { resumo?: ResumoDoLote })[],
  carteira: [cnpj: string, id?: string][] = [],
  opcoes: { link?: [linkId: string, clienteId: string] } = {},
): RepositorioFalso {
  const vazio = (): ResumoDoLote => ({
    recebidos: 0,
    lidas: 0,
    duplicadas: 0,
    quarentena: 0,
    clientesNovos: 0,
    recebidas: 0,
  });
  const falso: RepositorioFalso = {
    lotes: new Map(lotes.map((l) => [l.id, { ...l, resumo: l.resumo ?? vazio(), erro: null }])),
    clientes: new Map(carteira.map(([cnpj, id]) => [cnpj, id ?? novoId()])),
    clientesNovos: [],
    notas: new Map(),
    quarentena: [],
    assinaturas: new Map(),
    analises: [],
    concluidoEm: new Map(),
    cancelamentosPendentes: new Set(),
    falhaTemporaria: null,

    async lote(id) {
      const l = falso.lotes.get(id);
      return l ? { ...l } : null;
    },
    async iniciar(id) {
      const l = falso.lotes.get(id)!;
      l.situacao = "lendo";
      l.erro = null;
    },
    async limparQuarentenaAberta(loteId) {
      falso.quarentena = falso.quarentena.filter((q) => q.loteId !== loteId);
    },
    async clienteDoLink(linkId) {
      return opcoes.link && opcoes.link[0] === linkId ? opcoes.link[1] : null;
    },
    async carteira() {
      return new Map(falso.clientes);
    },
    async cadastrarCliente(_escritorio, dados) {
      const existente = falso.clientes.get(dados.cnpj);
      if (existente) return { clienteId: existente, criado: false };
      const id = novoId();
      falso.clientes.set(dados.cnpj, id);
      falso.clientesNovos.push(dados);
      return { clienteId: id, criado: true };
    },
    async gravarNota(n) {
      if (falso.falhaTemporaria) throw falso.falhaTemporaria;
      const chave = `${n.escritorioId}:${n.chave}`;
      const existente = falso.notas.get(chave);
      if (existente) return { notaId: existente.id, criada: false };
      const cancelada = n.situacao === "lida" && falso.cancelamentosPendentes.delete(chave);
      const id = novoId();
      falso.notas.set(chave, { ...n, id, situacaoFinal: cancelada ? "cancelada" : n.situacao });
      if (n.situacao === "lida" && !cancelada) {
        falso.analises.push({ notaId: id, idRequisicao: n.idRequisicao });
      }
      return { notaId: id, criada: true };
    },
    async registrarCancelamento(escritorioId, chave) {
      const nota = falso.notas.get(`${escritorioId}:${chave}`);
      if (nota) nota.situacaoFinal = "cancelada";
      else falso.cancelamentosPendentes.add(`${escritorioId}:${chave}`);
    },
    async registrarQuarentena(item) {
      falso.quarentena.push(item);
    },
    async atualizarProgresso(id, resumo) {
      falso.lotes.get(id)!.resumo = { ...resumo };
    },
    async concluir(id, resumo) {
      const l = falso.lotes.get(id)!;
      l.situacao = "concluido";
      l.resumo = { ...resumo };
      falso.concluidoEm.set(id, performance.now());
    },
    async falhar(id, motivo, resumo) {
      const l = falso.lotes.get(id)!;
      l.situacao = "falhou";
      l.erro = motivo;
      l.resumo = { ...resumo };
    },
    async registrarAssinaturas(_escritorio, itens) {
      for (const i of itens) falso.assinaturas.set(i.notaId, i.assinatura);
    },
  };
  return falso;
}

export type ArmazenamentoFalso = ArmazenamentoDoWorker & {
  arquivos: Map<string, Uint8Array>;
  chaves(balde: "entrada" | "xml"): string[];
};

export function criarArmazenamentoFalso(): ArmazenamentoFalso {
  const arquivos = new Map<string, Uint8Array>();
  const chave = (balde: string, caminho: string) => `${balde}|${caminho}`;
  return {
    arquivos,
    chaves: (balde) =>
      [...arquivos.keys()]
        .filter((k) => k.startsWith(`${balde}|`))
        .map((k) => k.slice(balde.length + 1)),
    async listar(balde, prefixo) {
      return [...arquivos.entries()]
        .filter(([k]) => k.startsWith(chave(balde, prefixo)))
        .map(([k, v]) => ({ caminho: k.slice(balde.length + 1), tamanho: v.byteLength }));
    },
    async baixarParaArquivo(balde, caminho, destino) {
      await writeFile(destino, arquivos.get(chave(balde, caminho))!);
    },
    async ler(balde, caminho) {
      return arquivos.get(chave(balde, caminho))!;
    },
    async guardar(balde, caminho, conteudo) {
      arquivos.set(chave(balde, caminho), conteudo);
    },
    async remover(balde, caminhos) {
      for (const c of caminhos) arquivos.delete(chave(balde, c));
    },
  };
}
