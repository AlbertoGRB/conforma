import type { DadosDoRelatorio } from "@conforma/dominio/relatorio";
import { vi } from "vitest";
import type {
  Causa,
  NotaAnalisada,
  NotaFaltando,
  ResumoDoCliente,
} from "@/shared/contratos/v1-analise";
import {
  RecusaDoBanco,
  type DependenciasDoRelatorio,
  type LinhaDoRelatorio,
  type RepositorioDeRelatorios,
} from "../portas";

export type FalsasDoRelatorio = DependenciasDoRelatorio & {
  estado: {
    placar: ResumoDoCliente;
    causas: Causa[];
    faltando: NotaFaltando[];
    notas: NotaAnalisada[];
    relatorios: { linha: LinhaDoRelatorio; dados: unknown }[];
    recusaAoPedir: string | null;
    ordem: string[];
  };
  fonteLeituras: ReturnType<typeof vi.fn>;
};

/** FonteFalsa: o que a 004 devolveria, em memória, sem dado de pessoa. */
export function placarFalso(sobre: Partial<ResumoDoCliente["placar"]> = {}): ResumoDoCliente {
  return {
    clienteId: "c",
    clienteNome: "Cliente Fictício",
    responsavelId: null,
    versoesDoMotor: [],
    placar: {
      competencia: "2026-10",
      notasConferidas: 100,
      conformes: 90,
      comProblema: 10,
      conformidadeBp: 9000,
      abertas: 10,
      corrigidas: 4,
      ignoradas: 0,
      porSeveridade: {
        bloqueia: { apontadas: 2, abertas: 2 },
        corrigir: { apontadas: 8, abertas: 8 },
        revisar: { apontadas: 0, abertas: 0 },
      },
      causasAbertas: 1,
      naoApuradas: 0,
      simuladas: 0,
      foraDaReforma: 0,
      semAnalise: 0,
      notasFaltando: 0,
      valorEmJogo: "250.00",
      valorEmJogo2027: null,
      valorConferido: "0",
      avaliacao: { corrigidas: 0, ignoradasPorDiscordancia: 0, abertas: 0 },
      ...sobre,
    },
  };
}

export function causaFalsa(): Causa {
  return {
    id: "k1",
    clienteId: "c",
    clienteNome: "Cliente Fictício",
    codigo: "base_diferente",
    severidade: "corrigir",
    simulado: false,
    situacao: "aberta",
    motivoParaIgnorar: null,
    exemplo: {
      titulo: "Base de cálculo diferente",
      oQueEstaErrado: "x",
      impacto: "y",
      orientacao: "Ajuste a base.",
    },
    notasAbertas: 10,
    notasTotal: 10,
    pendenciasAbertas: 10,
    pendenciasTotal: 10,
    valorEmJogo: "250.00",
    valorEmJogo2027: null,
    primeiraEmissao: "2026-10-01",
    ultimaEmissao: "2026-10-30",
    baixadaEm: null,
    baixadaPor: null,
  };
}

export function criarFalsasDoRelatorio(): FalsasDoRelatorio {
  const estado: FalsasDoRelatorio["estado"] = {
    placar: placarFalso(),
    causas: [causaFalsa()],
    faltando: [],
    notas: [],
    relatorios: [],
    recusaAoPedir: null,
    ordem: [],
  };
  const fonteLeituras = vi.fn();
  const repositorio: RepositorioDeRelatorios = {
    existente: async (clienteId, competencia, linguagem) =>
      estado.relatorios.find(
        (r) =>
          r.linha.clienteId === clienteId &&
          r.linha.competencia === competencia &&
          r.linha.linguagem === linguagem &&
          ["rascunho", "na_fila", "gerando"].includes(r.linha.situacao),
      )?.linha.id ?? null,
    criar: async (n) => {
      const id = `00000000-0000-4000-8000-${String(estado.relatorios.length + 1).padStart(12, "0")}`;
      estado.relatorios.push({
        linha: {
          id,
          clienteId: n.clienteId,
          competencia: n.competencia,
          linguagem: n.linguagem,
          secoes: n.secoes,
          situacao: "rascunho",
          motivoFalha: null,
          recadoOrigem: n.recadoOrigem,
          recado: n.recado,
          tamanhoBytes: null,
          paginas: null,
          criadoEm: "2026-11-24T12:00:00.000Z",
          geradoEm: null,
        },
        dados: n.dados,
      });
      return { id, criado: true };
    },
    editarRecado: async (id, recado) => {
      const r = estado.relatorios.find((x) => x.linha.id === id);
      if (!r) return false;
      r.linha.recado = recado || null;
      r.linha.recadoOrigem = "editado";
      return true;
    },
    pedirGeracao: async (id) => {
      if (estado.recusaAoPedir) throw new RecusaDoBanco(estado.recusaAoPedir);
      const r = estado.relatorios.find((x) => x.linha.id === id);
      if (!r) return null;
      if (r.linha.situacao === "rascunho") r.linha.situacao = "na_fila";
      return r.linha.situacao;
    },
    detalhe: async (id) => estado.relatorios.find((x) => x.linha.id === id) ?? null,
    caminhoParaBaixar: async (id) => {
      estado.ordem.push("trilha");
      return estado.relatorios.find((x) => x.linha.id === id)?.linha.situacao === "pronto"
        ? "a/b/c.pdf"
        : null;
    },
    apagar: async (id) => {
      const i = estado.relatorios.findIndex((x) => x.linha.id === id);
      if (i < 0) return null;
      estado.relatorios.splice(i, 1);
      return "";
    },
    listar: async () => ({
      itens: estado.relatorios.map((r) => r.linha),
      total: estado.relatorios.length,
    }),
  };
  return {
    estado,
    fonteLeituras,
    fonte: {
      placar: async (_c, _id, competencia) => {
        fonteLeituras("placar");
        return { ...estado.placar, placar: { ...estado.placar.placar, competencia } };
      },
      causasAbertas: async () => (fonteLeituras("causas"), estado.causas),
      faltando: async () => (fonteLeituras("faltando"), estado.faltando),
      notasComPendencia: async () => ({ itens: estado.notas, total: estado.notas.length }),
      catalogo: async () => ({ versaoRegras: "1.0.0" }),
    },
    repositorio,
    armazenamento: {
      urlAssinada: async () => {
        estado.ordem.push("assinatura");
        return "https://storage.exemplo.test/assinada";
      },
      apagar: async () => undefined,
    },
  };
}

export type { DadosDoRelatorio };
