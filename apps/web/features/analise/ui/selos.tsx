import type { ResultadoDaAnalise, Severidade } from "@conforma/dominio/analise";
import { SeloComIcone } from "@/shared/ui/selo-de-severidade";
import { rotuloDaSeveridade, rotuloDoResultado } from "../model/apresentacao";

export function SeloDeSeveridade({
  severidade,
  texto,
}: {
  severidade: Severidade;
  texto?: string;
}) {
  const r = rotuloDaSeveridade(severidade);
  return (
    <SeloComIcone tom={r.tom} icone={r.icone}>
      {texto ?? r.texto}
    </SeloComIcone>
  );
}

export function SeloSimulado() {
  return (
    <SeloComIcone tom="info" icone="simulado">
      Simulado
    </SeloComIcone>
  );
}

/** Resultado de uma nota. "Não apurado" e "sem análise" nunca saem verdes. */
export function SeloDoResultado({
  resultado,
  simulado,
  piorSeveridade,
}: {
  resultado: ResultadoDaAnalise | "sem_analise";
  simulado: boolean;
  piorSeveridade?: Severidade | null;
}) {
  const r = rotuloDoResultado(resultado, simulado);
  const gravidade =
    resultado === "com_pendencia" && piorSeveridade ? rotuloDaSeveridade(piorSeveridade) : null;
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <SeloComIcone tom={gravidade?.tom ?? r.tom} icone={gravidade?.icone ?? r.icone}>
        {gravidade ? `${r.texto}: ${gravidade.texto.toLowerCase()}` : r.texto}
      </SeloComIcone>
      {r.simulado && <SeloSimulado />}
    </span>
  );
}
