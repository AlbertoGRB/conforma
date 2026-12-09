import type { Decimal } from "@conforma/dominio/motor";
import type { ResultadoDaAnalise, Severidade } from "@conforma/dominio/analise";
import {
  MOTIVOS_DE_REGRA_DA_ANALISE,
  type NotaFaltando,
  type Placar,
} from "@/shared/contratos/v1-analise";
import type { Icone, Tom } from "./tons";

export type { Icone, Tom } from "./tons";

const FUSO = "America/Sao_Paulo";
export const SEM_VALOR = "—";

/* ---------- Conformidade e valores ---------- */

/** 9730 vira "97,3%". Trunca para uma casa: só 10000 mostra "100%". Nulo é "—", nunca "0%". */
export function formatarConformidade(bp: number | null): string {
  if (bp === null || !Number.isFinite(bp)) return SEM_VALOR;
  const limitado = Math.min(10000, Math.max(0, Math.trunc(bp)));
  if (limitado === 10000) return "100%";
  const decimos = Math.floor(limitado / 10);
  return `${Math.floor(decimos / 10)},${decimos % 10}%`;
}

function agruparMilhares(inteiro: string): string {
  return inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** "1234.56" vira "R$ 1.234,56" sem passar por number (acima de 2^53 não perde dígito). */
export function formatarReais(valor: Decimal | null, quandoNulo = "Sem valor calculado"): string {
  if (valor === null || valor === undefined) return quandoNulo;
  const partes = /^(-?)(\d+)(?:\.(\d+))?$/.exec(valor.trim());
  if (!partes) return quandoNulo;
  const sinal = partes[1] ?? "";
  let inteiro = BigInt(partes[2] ?? "0");
  const fracao = partes[3] ?? "";
  let centavos = BigInt((fracao + "00").slice(0, 2));
  if (fracao.length > 2 && Number(fracao[2]) >= 5) {
    centavos += 1n;
    if (centavos === 100n) {
      centavos = 0n;
      inteiro += 1n;
    }
  }
  const zero = inteiro === 0n && centavos === 0n;
  const texto = `${agruparMilhares(inteiro.toString())},${centavos.toString().padStart(2, "0")}`;
  return `${sinal && !zero ? "-" : ""}R$ ${texto}`;
}

/** "0.9" vira "0,9%". */
export function formatarDecimalDeAliquota(valor: string): string {
  return `${valor.replace(".", ",")}%`;
}

/** A pessoa digita "0,9"; a API quer "0.9". */
export function aliquotaParaApi(texto: string): string {
  return texto.trim().replace(",", ".");
}

export function numeroComPontos(numero: string): string {
  return agruparMilhares(numero.replace(/^0+(?=\d)/, ""));
}

/* ---------- Grupo do cliente ---------- */

export type GrupoDoCliente =
  "sem_dados" | "sem_notas" | "bloqueio" | "pendencia" | "para_conferir" | "conforme";

/** Um cliente só é "conforme" se nenhuma nota dele ficou sem conferir. */
export function grupoDoCliente(placar: Placar | null): GrupoDoCliente {
  if (!placar) return "sem_dados";
  if (placar.notasConferidas === 0 && placar.naoApuradas === 0 && placar.semAnalise === 0)
    return "sem_notas";
  if (placar.porSeveridade.bloqueia.abertas > 0) return "bloqueio";
  if (placar.abertas > 0) return "pendencia";
  if (placar.naoApuradas > 0 || placar.semAnalise > 0) return "para_conferir";
  return "conforme";
}

export const ROTULO_DO_GRUPO: Record<GrupoDoCliente, string> = {
  sem_dados: "Sem dados deste mês",
  sem_notas: "Sem notas no mês",
  bloqueio: "Com bloqueio",
  pendencia: "Com pendência",
  para_conferir: "Para conferir à mão",
  conforme: "Conforme",
};

/** "1 nota" ou "N notas". */
export function quantasNotas(n: number): string {
  return `${n} ${n === 1 ? "nota" : "notas"}`;
}

/** O tamanho de uma causa: notas para conferir à mão (revisar) ou um ajuste que resolve todas. */
export function textoDaCausa(severidade: Severidade, notasAbertas: number): string {
  return severidade === "revisar"
    ? `${quantasNotas(notasAbertas)} para conferir`
    : `1 ajuste resolve ${quantasNotas(notasAbertas)}`;
}

/* ---------- Selos ---------- */

export type Rotulo = { texto: string; tom: Tom; icone: Icone };

export function rotuloDaSeveridade(s: Severidade): Rotulo {
  if (s === "bloqueia") return { texto: "Bloqueia", tom: "erro", icone: "bloqueio" };
  if (s === "corrigir") return { texto: "Corrigir", tom: "atencao", icone: "alerta" };
  return { texto: "Revisar", tom: "info", icone: "olho" };
}

/** `nao_apurado`, `sem_analise` e `fora_da_reforma` nunca saem com o tom de sucesso. */
export function rotuloDoResultado(
  resultado: ResultadoDaAnalise | "sem_analise",
  simulado: boolean,
): Rotulo & { simulado: boolean } {
  const base: Rotulo =
    resultado === "conforme"
      ? { texto: "Conforme", tom: "sucesso", icone: "certo" }
      : resultado === "com_pendencia"
        ? { texto: "Com pendência", tom: "atencao", icone: "alerta" }
        : resultado === "nao_apurado"
          ? { texto: "Para conferir à mão", tom: "neutro", icone: "mao" }
          : resultado === "fora_da_reforma"
            ? { texto: "Fora da reforma", tom: "neutro", icone: "traco" }
            : { texto: "Aguardando conferência", tom: "neutro", icone: "relogio" };
  return { ...base, simulado };
}

/* ---------- Competências ---------- */

export function competenciaAtual(agora: Date): string {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: FUSO,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(agora);
  const valor = (t: string) => partes.find((p) => p.type === t)?.value ?? "";
  return `${valor("year")}-${valor("month")}`;
}

/** Até o dia 20, o vencimento do DAS e do PGDAS-D, o escritório ainda fecha o mês anterior (spec 021). */
const ULTIMO_DIA_DO_FECHAMENTO = 20;

/** O mês que o escritório está fechando, ou null do dia 21 em diante. Dia contado em Brasília. */
export function mesEmFechamento(agora: Date): string | null {
  const dia = Number(
    new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, day: "2-digit" }).format(agora),
  );
  return dia <= ULTIMO_DIA_DO_FECHAMENTO ? ultimasCompetencias(2, agora)[1]! : null;
}

/** O mês em que as telas abrem: o do fechamento até o dia 20, o corrente depois. */
export function competenciaPadrao(agora: Date): string {
  return mesEmFechamento(agora) ?? competenciaAtual(agora);
}

/** Da mais recente para a mais antiga. */
export function ultimasCompetencias(quantas: number, agora: Date): string[] {
  const [ano, mes] = competenciaAtual(agora).split("-").map(Number) as [number, number];
  const saida: string[] = [];
  for (let i = 0; i < quantas; i++) {
    const indice = ano * 12 + (mes - 1) - i;
    const a = Math.floor(indice / 12);
    const m = (indice % 12) + 1;
    saida.push(`${a}-${String(m).padStart(2, "0")}`);
  }
  return saida;
}

const MESES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

/** "2026-11" vira "novembro". */
export function nomeDoMes(c: string): string {
  return MESES[Number(c.split("-")[1]) - 1] ?? c;
}

export function rotuloDaCompetencia(c: string): string {
  const [ano, mes] = c.split("-");
  const nome = MESES[Number(mes) - 1];
  return nome ? `${nome} de ${ano}` : c;
}

export function mesCurto(c: string): string {
  const [ano, mes] = c.split("-");
  return `${MESES[Number(mes) - 1]?.slice(0, 3) ?? ""}/${(ano ?? "").slice(2)}`;
}

/** Valor vindo da URL: o que não for yyyy-MM cai no padrão. */
export function competenciaDaUrl(texto: string | null | undefined, padrao: string): string {
  return texto && /^\d{4}-(0[1-9]|1[0-2])$/.test(texto) ? texto : padrao;
}

/* ---------- Notas faltando ---------- */

const MODELO_DE_NOTA = { nfe: "NF-e", nfce: "NFC-e", nfse: "NFS-e" } as const;
export const rotuloDoModelo = (m: keyof typeof MODELO_DE_NOTA) => MODELO_DE_NOTA[m];

export function textoDoFaltando(f: NotaFaltando): string {
  if (f.tipo === "cliente_sem_nota") {
    return f.competencia
      ? `Não chegou nenhuma nota de ${rotuloDaCompetencia(f.competencia)}`
      : "Não chegou nenhuma nota";
  }
  const modelo = f.modelo ? MODELO_DE_NOTA[f.modelo] : "nota";
  if (!f.numeroDe) return "Muitos números sem nota; pode ser troca de série";
  if (!f.numeroAte || f.numeroAte === f.numeroDe)
    return `Falta a ${modelo} número ${numeroComPontos(f.numeroDe)}`;
  return `Faltam as notas ${numeroComPontos(f.numeroDe)} a ${numeroComPontos(f.numeroAte)} (${modelo})`;
}

/* ---------- Regra de negócio e chave ---------- */

const MENSAGENS_DA_REGRA: Record<(typeof MOTIVOS_DE_REGRA_DA_ANALISE)[number], string> = {
  JA_BAIXADA: "Esta causa já estava baixada. Atualizamos a lista.",
  NADA_PARA_BAIXAR: "Não havia nada para baixar nesta causa.",
  ESCOPO_GRANDE: "São notas demais de uma vez. Escolha uma competência e tente de novo.",
  CLIENTE_INATIVO:
    "Este cliente está pausado ou arquivado. Reative o cliente para conferir de novo.",
  COMPETENCIA_FUTURA: "Não dá para conferir uma competência que ainda não chegou.",
};

export function mensagemDaRegraDaAnalise(
  codigo: (typeof MOTIVOS_DE_REGRA_DA_ANALISE)[number],
): string {
  return MENSAGENS_DA_REGRA[codigo];
}

export type ChaveDetectada =
  { tipo: "chave"; chave: string } | { tipo: "incompleta"; digitos: number } | null;

/** Só dígitos, espaços, pontos e traços. 44 ou 50 dígitos é chave; perto disso, incompleta. */
export function detectarChaveDeAcesso(texto: string): ChaveDetectada {
  if (!/^[\d\s.\-]+$/.test(texto)) return null;
  const digitos = texto.replace(/[\s.\-]/g, "");
  if (digitos.length === 44 || digitos.length === 50) return { tipo: "chave", chave: digitos };
  if (digitos.length >= 30 && digitos.length < 50)
    return { tipo: "incompleta", digitos: digitos.length };
  return null;
}

export function faltamParaChave(digitos: number): number {
  return digitos < 44 ? 44 - digitos : 50 - digitos;
}

/** Texto que parece número de nota: dígitos, pontos e traços, de 1 a 9 dígitos. */
export function numeroDeNotaDigitado(texto: string): string | null {
  if (!/^[\d.\-\s]+$/.test(texto)) return null;
  const digitos = texto.replace(/[\s.\-]/g, "");
  return /^\d{1,9}$/.test(digitos) ? digitos : null;
}
