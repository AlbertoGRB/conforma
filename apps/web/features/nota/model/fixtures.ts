/**
 * Fixtures tipadas pelo contrato da 004 (`AnaliseDaNota`, `Pendencia`). Tudo fictício: CNPJ de
 * exemplo, sem nome de pessoa, sem chave de acesso inteira. A nota é a da rejeição 1091 (dois itens).
 */
import type { ItemComparado } from "@conforma/dominio/analise";
import type { AnaliseDaNota, Pendencia } from "@/shared/contratos/v1-analise";

export const ID_NOTA = "aaaaaaaa-aaaa-4aaa-8aaa-000000000001";
export const ID_CLIENTE = "cccccccc-cccc-4ccc-8ccc-000000000001";
export const ID_CAUSA = "eeeeeeee-eeee-4eee-8eee-000000000001";
export const ID_PENDENCIA = "bbbbbbbb-bbbb-4bbb-8bbb-000000000001";

export const pendenciaTotalNaoFecha: Pendencia = {
  id: ID_PENDENCIA,
  causaId: ID_CAUSA,
  notaId: ID_NOTA,
  clienteId: ID_CLIENTE,
  nota: { id: ID_NOTA, numero: "18204", modelo: "nfe", serie: "1", emitidaEm: "2027-02-10" },
  codigo: "total_nao_fecha",
  severidade: "bloqueia",
  item: null,
  campo: "vIBS",
  situacao: "aberta",
  motivoParaIgnorar: null,
  simulado: false,
  declarado: "2315.79",
  motor: "690.52",
  unidade: "reais",
  impacto: "1625.27",
  impacto2027: null,
  dados: { campoDoTotal: "vIBS" },
  descricao: {
    titulo: "O total da nota não fecha com a soma dos itens",
    oQueEstaErrado: "O total declarado é diferente da soma dos itens.",
    impacto: "A nota pode ser rejeitada.",
    orientacao: "Peça ao cliente que some o imposto item por item.",
  },
  detectadaEm: "2027-02-10T12:00:00.000Z",
  baixadaEm: null,
  baixadaPor: null,
};

function itemConferido(n: number, base: string, ibs: string, cbs: string): ItemComparado {
  const valores = {
    baseCalculo: base,
    ibsUf: null,
    ibsMun: null,
    ibs: { aliquota: "0.10", valor: ibs },
    cbs: { aliquota: "0.90", valor: cbs },
  };
  return {
    n,
    situacao: "conferido",
    estadoNoMotor: null,
    codigosDoMotor: [],
    baseDoMotor: base,
    declarado: valores,
    motor: valores,
    memoriaDeCalculo: null,
  };
}

export const analiseComPendencia: AnaliseDaNota = {
  nota: {
    id: ID_NOTA,
    clienteId: ID_CLIENTE,
    clienteNome: "Ponte Alta Distribuidora",
    modelo: "nfe",
    numero: "18204",
    serie: "1",
    chaveMascarada: "3527...0001",
    emitidaEm: "2027-02-10",
    competencia: "2027-02",
    valorTotal: "3006.31",
    resultado: "com_pendencia",
    motivosNaoApurado: [],
    simulado: false,
    pendenciasAbertas: 1,
    piorSeveridade: "bloqueia",
    xmlDisponivel: true,
    situacao: "lida",
  },
  espera: null,
  analise: {
    id: "dddddddd-dddd-4ddd-8ddd-000000000001",
    resultado: "com_pendencia",
    simulado: false,
    criadaEm: "2027-02-10T12:00:00.000Z",
    versaoRegras: "1.0.0",
    versaoDoLeitor: "2.0.0",
    motor: { regimeRegular: null, simplesNacional: null },
    conferencias: { leiaute: "ok", aliquota: "motor", pendenciasTruncadas: 0 },
    primeiraConclusiva: null,
  },
  itens: [itemConferido(1, "2315.79", "2.32", "20.84"), itemConferido(2, "690.52", "0.69", "6.21")],
  totais: {
    declarado: { vBC: "3006.31", vIBS: "3.01", vCBS: "27.05" },
    motor: { vBC: "3006.31", vIBS: "3.01", vCBS: "27.05" },
  },
  pendencias: [pendenciaTotalNaoFecha],
  naoApurado: [],
  historico: [],
};
