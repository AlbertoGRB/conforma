import type { ItemComparado, MotivoNaoApurado, Severidade } from "@conforma/dominio/analise";
import type { AnaliseDaNota, NotaAnalisada } from "@/shared/contratos/v1-analise";
import { decimaisDiferem } from "@/shared/lib/formatar-decimal";

export const CHAVES_DA_NOTA = {
  todas: ["notas"] as const,
  dados: (id: string) => ["notas", id, "dados"] as const,
};

export const ROTULO_MODELO: Record<NotaAnalisada["modelo"], string> = {
  nfe: "NF-e",
  nfce: "NFC-e",
  nfse: "NFS-e",
};

export function rotuloDaNota(modelo: NotaAnalisada["modelo"], numero: string): string {
  return `${ROTULO_MODELO[modelo]} ${numero.replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
}

/** NCM de 8 posições em 0000.00.00; outro formato sai como veio. */
export function formatarNcm(ncm: string): string {
  return /^\d{8}$/.test(ncm) ? `${ncm.slice(0, 4)}.${ncm.slice(4, 6)}.${ncm.slice(6)}` : ncm;
}

export const ROTULO_SEVERIDADE: Record<Severidade, { rotulo: string; ajuda: string }> = {
  bloqueia: { rotulo: "Bloqueia", ajuda: "rejeição provável" },
  corrigir: { rotulo: "Corrigir", ajuda: "corrija nas próximas notas" },
  revisar: { rotulo: "Revisar", ajuda: "vale conferir" },
};

export type TomDoSelo = "sucesso" | "erro" | "atencao" | "info" | "neutro";

type ResultadoDaTela = NotaAnalisada["resultado"];

/** Os três estados do indicador mais os dois que não são conclusão. "Não apurado" nunca é verde. */
export const RESULTADO_DA_TELA: Record<
  ResultadoDaTela,
  { rotulo: string; tom: TomDoSelo; frase: string }
> = {
  conforme: {
    rotulo: "Conforme",
    tom: "sucesso",
    frase: "O motor oficial recalculou a nota e os valores bateram.",
  },
  com_pendencia: {
    rotulo: "Com pendência",
    tom: "erro",
    frase: "O motor oficial achou diferença ou problema nesta nota.",
  },
  nao_apurado: {
    rotulo: "Não apurado",
    tom: "info",
    frase: "O Conforma não conseguiu conferir esta nota. Isto não quer dizer que ela esteja certa.",
  },
  fora_da_reforma: {
    rotulo: "Fora da reforma",
    tom: "neutro",
    frase: "Esta nota não entra na conferência do IBS e da CBS.",
  },
  sem_analise: {
    rotulo: "Sem análise",
    tom: "neutro",
    frase: "Esta nota ainda não foi analisada.",
  },
};

export const FRASE_DA_ESPERA: Record<NonNullable<AnaliseDaNota["espera"]>, string> = {
  na_fila: "A análise desta nota está na fila. Volte em alguns minutos.",
  cliente_pausado: "O cliente está pausado, então a nota não é analisada.",
  conta_sem_acesso: "A conta está sem acesso, então a nota não é analisada.",
  nao_analisavel: "Esta nota não pode ser analisada.",
};

export type SituacaoDaLinha = "confere" | "diverge" | "nao_apurado" | "parcial" | "sem_grupo";

export const ROTULO_DA_LINHA: Record<SituacaoDaLinha, string> = {
  confere: "Confere",
  diverge: "Diverge",
  nao_apurado: "Não apurado",
  parcial: "Parcial",
  sem_grupo: "Sem grupo",
};

/** Diferença entre o declarado e o motor em IBS e CBS do item. Só texto de decimais, sem number. */
export function divergencias(item: ItemComparado) {
  const d = item.declarado;
  const m = item.motor;
  return {
    cbs: !!d && !!m && decimaisDiferem(d.cbs?.valor ?? null, m.cbs?.valor ?? null),
    ibs: !!d && !!m && decimaisDiferem(d.ibs?.valor ?? null, m.ibs?.valor ?? null),
  };
}

export function situacaoDaLinha(item: ItemComparado): SituacaoDaLinha {
  if (item.situacao === "nao_apurado") return "nao_apurado";
  if (item.situacao === "sem_grupo") return "sem_grupo";
  const d = divergencias(item);
  if (d.cbs || d.ibs) return "diverge";
  return item.situacao === "parcial" ? "parcial" : "confere";
}

export const ORDEM_DE_SEVERIDADE: Severidade[] = ["bloqueia", "corrigir", "revisar"];

export type { MotivoNaoApurado };
