import type { VersaoMotor } from "../motor/index.ts";
import type { VersoesDoMotor } from "./tipos.ts";

function igual(a: VersaoMotor, b: VersaoMotor): boolean {
  return (
    a.versaoApp === b.versaoApp && a.versaoDb === b.versaoDb && a.dataVersaoDb === b.dataVersaoDb
  );
}

/** A pergunta da 018: esta análise é de uma versão antiga do motor ou das regras? */
export function analiseDesatualizada(
  a: { versaoRegras: string; versaoMotor: VersoesDoMotor },
  atual: { versaoRegras: string; versaoMotor: VersoesDoMotor },
): boolean {
  if (a.versaoRegras !== atual.versaoRegras) return true;
  for (const motor of ["regimeRegular", "simplesNacional"] as const) {
    const antiga = a.versaoMotor[motor];
    const nova = atual.versaoMotor[motor];
    if (antiga && nova && !igual(antiga, nova)) return true;
  }
  return false;
}

function parte(v: VersaoMotor | null): string {
  return v ? `${v.versaoApp}/${v.versaoDb}/${v.dataVersaoDb}` : "-";
}

/** Ex.: `rr=1.7.2/V0073/2026-11-09;sn=-`. É a chave de versão da unicidade da análise. */
export function chaveDaVersaoDoMotor(v: VersoesDoMotor): string {
  return `rr=${parte(v.regimeRegular)};sn=${parte(v.simplesNacional)}`;
}
