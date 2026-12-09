import type { DadosDoRelatorio } from "@conforma/dominio/relatorio";
import type { RelatorioDetalhe, RelatorioResumo } from "@/shared/contratos/v1-relatorio";

// Tudo fictício. CNPJ de teste, nomes inventados, nenhum dado de pessoa.
export const ID_RELATORIO = "9b1d3c6e-1f2a-4b5c-8d7e-0a1b2c3d4e01";
export const ID_CLIENTE_REL = "9b1d3c6e-1f2a-4b5c-8d7e-0a1b2c3d4e02";

export function dadosDoRelatorioExemplo(sobre: Partial<DadosDoRelatorio> = {}): DadosDoRelatorio {
  return {
    versaoDoModelo: 1,
    retratoEm: "2026-11-25T15:30:00.000Z",
    competencia: "2026-10",
    linguagem: "dono",
    secoes: ["resumo", "valor_em_jogo", "pendencias"],
    escritorio: { nome: "Contábil Aurora Ltda", corHex: "#0E4D5C", logoCaminho: null },
    cliente: { nome: "Distribuidora Ponte Alta Ltda", cnpj: "11222333000181", nomeOcultado: false },
    placar: {
      notasConferidas: 412,
      conformidadeBp: 8620,
      abertas: 57,
      corrigidas: 48,
      ignoradas: 2,
      bloqueiamApontadas: 2,
      naoApuradas: 3,
      simuladas: 0,
      foraDaReforma: 0,
      valorEmJogo: "1234.56",
      valorEmJogo2027: null,
      valorConferido: null,
    },
    anterior: { competencia: "2026-09", conformidadeBp: 8400 },
    causas: [
      {
        codigo: "base_diferente",
        severidade: "bloqueia",
        simulado: false,
        notasAbertas: 12,
        valorEmJogo: "100.00",
        titulo: "Base de cálculo diferente",
        orientacao: "Ajuste a base.",
      },
    ],
    causasRestantes: 0,
    faltando: [],
    faltandoRestantes: 0,
    notas: [],
    notasRestantes: 0,
    recado: { texto: "Segue o resumo do mês.", origem: "ia" },
    versoes: { regras: "1.0.0", motor: null },
    avisos: [],
    ...sobre,
  };
}

export function relatorioExemplo(sobre: Partial<RelatorioDetalhe> = {}): RelatorioDetalhe {
  return {
    id: ID_RELATORIO,
    clienteId: ID_CLIENTE_REL,
    clienteNome: "Distribuidora Ponte Alta Ltda",
    competencia: "2026-10",
    linguagem: "dono",
    secoes: ["resumo", "valor_em_jogo", "pendencias"],
    situacao: "rascunho",
    motivoFalha: null,
    recadoOrigem: "ia",
    tamanhoBytes: null,
    paginas: null,
    criadoEm: "2026-11-25T15:30:00.000Z",
    geradoEm: null,
    venceEm: "2026-11-26T15:30:00.000Z",
    dados: dadosDoRelatorioExemplo(),
    recado: "Segue o resumo do mês.",
    avisos: [],
    ...sobre,
  };
}

export function resumoDe(r: RelatorioDetalhe): RelatorioResumo {
  const resumo: Partial<RelatorioDetalhe> = { ...r };
  delete resumo.dados;
  delete resumo.recado;
  delete resumo.avisos;
  return resumo as RelatorioResumo;
}
