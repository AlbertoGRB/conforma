import type { z } from "zod";
import type {
  clientesDoResumoConsulta,
  listarCausasConsulta,
  listarFaltandoConsulta,
  listarNotasConsulta,
  listarPendenciasDaCausaConsulta,
  placarDoClienteConsulta,
  resumoConsulta,
} from "@/shared/contratos/v1-analise";

export const POR_PAGINA_PADRAO = 20;

function montar(valores: Record<string, unknown>): URLSearchParams {
  const consulta = new URLSearchParams();
  for (const [chave, valor] of Object.entries(valores)) {
    if (valor === undefined || valor === null || valor === "") continue;
    consulta.set(chave, String(valor));
  }
  return consulta;
}

export type FiltrosDeResumo = z.input<typeof resumoConsulta>;
export type FiltrosDeClientesDoResumo = z.input<typeof clientesDoResumoConsulta>;
export type FiltrosDePlacar = z.input<typeof placarDoClienteConsulta>;
export type FiltrosDeCausas = z.input<typeof listarCausasConsulta>;
export type FiltrosDePendenciasDaCausa = z.input<typeof listarPendenciasDaCausaConsulta>;
export type FiltrosDeNotas = z.input<typeof listarNotasConsulta>;
export type FiltrosDeFaltando = z.input<typeof listarFaltandoConsulta>;

// Cada montador só emite parâmetro do Zod estrito da 004: o teste confere.
export const consultaDoResumo = (f: FiltrosDeResumo = {}) =>
  montar({ competencia: f.competencia, responsavelId: f.responsavelId });

export const consultaDeClientesDoResumo = (f: FiltrosDeClientesDoResumo) =>
  montar({
    competencia: f.competencia,
    responsavelId: f.responsavelId,
    ordem: f.ordem,
    pagina: f.pagina,
    porPagina: f.porPagina,
  });

export const consultaDoPlacar = (f: FiltrosDePlacar = {}) => montar({ competencia: f.competencia });

export const consultaDeCausas = (f: FiltrosDeCausas = {}) =>
  montar({
    situacao: f.situacao,
    severidade: f.severidade,
    codigo: f.codigo,
    clienteId: f.clienteId,
    responsavelId: f.responsavelId,
    competencia: f.competencia,
    simulado: f.simulado,
    ordem: f.ordem,
    pagina: f.pagina,
    porPagina: f.porPagina,
  });

export const consultaDePendenciasDaCausa = (f: FiltrosDePendenciasDaCausa = {}) =>
  montar({ situacao: f.situacao, pagina: f.pagina, porPagina: f.porPagina });

export const consultaDeNotas = (f: FiltrosDeNotas = {}) =>
  montar({
    clienteId: f.clienteId,
    competencia: f.competencia,
    resultado: f.resultado,
    motivo: f.motivo,
    modelo: f.modelo,
    numero: f.numero,
    comPendenciaAberta: f.comPendenciaAberta,
    pagina: f.pagina,
    porPagina: f.porPagina,
  });

export const consultaDeFaltando = (f: FiltrosDeFaltando = {}) =>
  montar({
    tipo: f.tipo,
    clienteId: f.clienteId,
    situacao: f.situacao,
    pagina: f.pagina,
    porPagina: f.porPagina,
  });

export function comConsulta(caminho: string, consulta: URLSearchParams): string {
  const texto = consulta.toString();
  return texto ? `${caminho}?${texto}` : caminho;
}
