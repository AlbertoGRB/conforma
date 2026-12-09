import {
  RecusaDaExportacao,
  type DependenciasDaExportacao,
  type LinhaDaExportacao,
} from "../portas";

export type FalsasDaExportacao = DependenciasDaExportacao & {
  estado: {
    exportacoes: LinhaDaExportacao[];
    /** Quem não é dono recebe nulo ao pedir; o teste liga e desliga. */
    podePedir: boolean;
    pedidos: number;
    ordem: string[];
  };
};

export function linhaDeExportacao(sobre: Partial<LinhaDaExportacao> = {}): LinhaDaExportacao {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    situacao: "na_fila",
    tamanhoBytes: null,
    criadoEm: "2026-12-03T15:00:00.000Z",
    prontaEm: null,
    expiraEm: null,
    motivoFalha: null,
    ...sobre,
  };
}

/** Repositório e Storage de mentira, em memória, sem dado de pessoa. */
export function criarFalsasDaExportacao(): FalsasDaExportacao {
  const estado: FalsasDaExportacao["estado"] = {
    exportacoes: [],
    podePedir: true,
    pedidos: 0,
    ordem: [],
  };
  return {
    estado,
    repositorio: {
      pedir: async () => {
        if (!estado.podePedir) return null;
        const andamento = estado.exportacoes.find((x) =>
          ["na_fila", "gerando"].includes(x.situacao),
        );
        if (andamento) return { id: andamento.id, criado: false };
        estado.pedidos += 1;
        const id = `00000000-0000-4000-8000-${String(estado.exportacoes.length + 1).padStart(12, "0")}`;
        estado.exportacoes.unshift(linhaDeExportacao({ id }));
        return { id, criado: true };
      },
      detalhe: async (id) => estado.exportacoes.find((x) => x.id === id) ?? null,
      listar: async (limite) => estado.exportacoes.slice(0, limite),
      caminhoParaBaixar: async (id) => {
        estado.ordem.push("trilha");
        const e = estado.exportacoes.find((x) => x.id === id);
        if (!e) return null;
        if (e.situacao !== "pronta") throw new RecusaDaExportacao("situacao_invalida");
        return `escritorio/${id}.zip`;
      },
    },
    armazenamento: {
      urlAssinada: async () => {
        estado.ordem.push("assinatura");
        return "https://storage.exemplo.test/assinada";
      },
    },
  };
}
