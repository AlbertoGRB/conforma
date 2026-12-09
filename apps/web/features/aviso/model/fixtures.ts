/** Fixtures tipadas pelo contrato da 004 (`Causa`) e da 006 (`DadosDaNota`) para telas e testes. */
import type { Causa } from "@/shared/contratos/v1-analise";
import type { DadosDaNota } from "@/shared/contratos/v1-aviso";
import { ID_CAUSA, ID_CLIENTE, pendenciaTotalNaoFecha } from "@/features/nota/model/fixtures";

export { ID_CAUSA, ID_CLIENTE, pendenciaTotalNaoFecha };

export const causaTotalNaoFecha: Causa = {
  id: ID_CAUSA,
  clienteId: ID_CLIENTE,
  clienteNome: "Ponte Alta Distribuidora",
  codigo: "total_nao_fecha",
  severidade: "bloqueia",
  simulado: false,
  situacao: "aberta",
  motivoParaIgnorar: null,
  exemplo: pendenciaTotalNaoFecha.descricao,
  notasAbertas: 2,
  notasTotal: 2,
  pendenciasAbertas: 2,
  pendenciasTotal: 2,
  valorEmJogo: "1625.27",
  valorEmJogo2027: null,
  primeiraEmissao: "2027-02-10",
  ultimaEmissao: "2027-02-12",
  baixadaEm: null,
  baixadaPor: null,
};

export const dadosDaNotaExemplo: DadosDaNota = {
  notaId: pendenciaTotalNaoFecha.notaId,
  ambiente: "producao",
  emitente: {
    cnpj: "11222333000181",
    razaoSocial: "Ponte Alta Distribuidora Ltda",
    uf: "MG",
    municipioIbge: "3127107",
    regime: "normal",
  },
  destinatario: { tipo: "cnpj", cnpj: "98765432000110", uf: "SP", municipioIbge: "3550308" },
  municipioFatoGerador: "3127107",
  itens: [
    {
      n: 1,
      descricao: "Caixa de parafusos",
      ncm: "73181500",
      nbs: null,
      cfop: "5102",
      quantidade: "10",
      unidade: "CX",
      cst: "000",
      cClassTrib: "000001",
      componentes: {
        vProd: "2315.79",
        vFrete: "0",
        vSeg: "0",
        vOutro: "0",
        vDesc: "0",
        vICMS: "0",
        vFCP: "0",
        vPIS: "0",
        vCOFINS: "0",
      },
    },
  ],
  nfse: null,
  danfse: { disponivel: false, motivo: "nao_e_nfse", situacao: "valida", xmlApagadoEm: null },
};
