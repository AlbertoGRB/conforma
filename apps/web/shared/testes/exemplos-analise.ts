import type {
  Causa,
  CatalogoDaAnalise,
  NotaAnalisada,
  NotaFaltando,
  Pendencia,
  Placar,
  ResumoDoCliente,
  SimplesDoCliente,
} from "@/shared/contratos/v1-analise";
import { ID_RAFAEL } from "./exemplos";

// Tudo fictício: nomes inventados, domínios .test, sem CPF e sem chave de acesso inteira.
export const ID_CAUSA = "11111111-1111-4111-8111-111111111101";
export const ID_CAUSA_2 = "11111111-1111-4111-8111-111111111102";
export const ID_CLIENTE_A = "22222222-2222-4222-8222-222222222201";
export const ID_CLIENTE_B = "22222222-2222-4222-8222-222222222202";
export const ID_CLIENTE_C = "22222222-2222-4222-8222-222222222203";
export const ID_NOTA = "33333333-3333-4333-8333-333333333301";

export function placarExemplo(substituir: Partial<Placar> = {}): Placar {
  return {
    competencia: "2026-11",
    notasConferidas: 120,
    conformes: 100,
    comProblema: 20,
    conformidadeBp: 8333,
    abertas: 20,
    corrigidas: 4,
    ignoradas: 1,
    porSeveridade: {
      bloqueia: { apontadas: 3, abertas: 3 },
      corrigir: { apontadas: 12, abertas: 10 },
      revisar: { apontadas: 8, abertas: 7 },
    },
    causasAbertas: 6,
    naoApuradas: 2,
    simuladas: 0,
    foraDaReforma: 1,
    semAnalise: 0,
    notasFaltando: 2,
    valorEmJogo: "1234.56",
    valorEmJogo2027: "9007199254740993.00",
    valorConferido: "8000.00",
    avaliacao: { corrigidas: 4, ignoradasPorDiscordancia: 0, abertas: 20 },
    ...substituir,
  };
}

export function placarVazio(substituir: Partial<Placar> = {}): Placar {
  return placarExemplo({
    notasConferidas: 0,
    conformes: 0,
    comProblema: 0,
    conformidadeBp: null,
    abertas: 0,
    corrigidas: 0,
    ignoradas: 0,
    porSeveridade: {
      bloqueia: { apontadas: 0, abertas: 0 },
      corrigir: { apontadas: 0, abertas: 0 },
      revisar: { apontadas: 0, abertas: 0 },
    },
    causasAbertas: 0,
    naoApuradas: 0,
    foraDaReforma: 0,
    notasFaltando: 0,
    valorEmJogo: "0.00",
    valorEmJogo2027: null,
    valorConferido: "0.00",
    avaliacao: { corrigidas: 0, ignoradasPorDiscordancia: 0, abertas: 0 },
    ...substituir,
  });
}

export function resumoDoClienteExemplo(
  clienteId: string,
  clienteNome: string,
  placar: Placar,
): ResumoDoCliente {
  return { clienteId, clienteNome, responsavelId: ID_RAFAEL, placar, versoesDoMotor: [] };
}

export function causaExemplo(substituir: Partial<Causa> = {}): Causa {
  return {
    id: ID_CAUSA,
    clienteId: ID_CLIENTE_A,
    clienteNome: "Distribuidora Ponte Alta Ltda",
    codigo: "base_diferente",
    severidade: "corrigir",
    simulado: false,
    situacao: "aberta",
    motivoParaIgnorar: null,
    exemplo: {
      titulo: "CST incompatível com o regime",
      oQueEstaErrado: "A nota usa um CST que o regime do emitente não permite.",
      impacto: "A nota pode ser rejeitada.",
      orientacao: "Peça a correção do CST ao emitente.",
    },
    notasAbertas: 6,
    notasTotal: 6,
    pendenciasAbertas: 6,
    pendenciasTotal: 6,
    valorEmJogo: "480.00",
    valorEmJogo2027: null,
    primeiraEmissao: "2026-11-02",
    ultimaEmissao: "2026-11-20",
    baixadaEm: null,
    baixadaPor: null,
    ...substituir,
  };
}

export function pendenciaExemplo(substituir: Partial<Pendencia> = {}): Pendencia {
  return {
    id: "44444444-4444-4444-8444-444444444401",
    causaId: ID_CAUSA,
    notaId: ID_NOTA,
    clienteId: ID_CLIENTE_A,
    nota: { id: ID_NOTA, numero: "18204", modelo: "nfe", serie: "1", emitidaEm: "2026-11-05" },
    codigo: "base_diferente",
    severidade: "corrigir",
    item: 1,
    campo: "vIBS",
    situacao: "aberta",
    motivoParaIgnorar: null,
    simulado: false,
    declarado: "10.00",
    motor: "12.50",
    unidade: "reais",
    impacto: "2.50",
    impacto2027: null,
    dados: {},
    descricao: causaExemplo().exemplo,
    detectadaEm: "2026-11-05T12:00:00.000Z",
    baixadaEm: null,
    baixadaPor: null,
    ...substituir,
  };
}

export function notaAnalisadaExemplo(substituir: Partial<NotaAnalisada> = {}): NotaAnalisada {
  return {
    id: ID_NOTA,
    clienteId: ID_CLIENTE_A,
    clienteNome: "Distribuidora Ponte Alta Ltda",
    modelo: "nfe",
    numero: "18204",
    serie: "1",
    chaveMascarada: "******123456",
    emitidaEm: "2026-11-05",
    competencia: "2026-11",
    valorTotal: "1500.00",
    resultado: "com_pendencia",
    motivosNaoApurado: [],
    simulado: false,
    pendenciasAbertas: 2,
    piorSeveridade: "corrigir",
    ...substituir,
  };
}

export function faltandoExemplo(substituir: Partial<NotaFaltando> = {}): NotaFaltando {
  return {
    id: "55555555-5555-4555-8555-555555555501",
    clienteId: ID_CLIENTE_A,
    clienteNome: "Distribuidora Ponte Alta Ltda",
    tipo: "numeracao",
    modelo: "nfe",
    serie: "1",
    competencia: "2026-11",
    numeroDe: "18201",
    numeroAte: "18201",
    situacao: "aberta",
    motivo: null,
    ...substituir,
  };
}

export const simplesExemplo: SimplesDoCliente = {
  clienteId: ID_CLIENTE_A,
  cAtivSN: null,
  aliquotas: [],
};

export const catalogoExemplo: CatalogoDaAnalise = {
  pendencias: [],
  motivos: [
    {
      motivo: "aliquota_simples_ausente",
      titulo: "Falta a alíquota do Simples",
      oQueFazer: "Informe a alíquota efetiva do mês na aba Simples do cliente.",
    },
  ],
  atividadesSimples: [],
  versaoRegras: "2026.11",
};
