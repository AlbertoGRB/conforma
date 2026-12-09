import { absoluto, escalar, ESCALA } from "./decimal.ts";
import type { AliquotaDeReferencia, PendenciaNova } from "./tipos.ts";

const POTENCIA = 10n ** BigInt(ESCALA);

/**
 * Valor em jogo em 2027, só para `base_diferente` e `desconto_fora_da_base` (decisão 8): a diferença
 * de base vezes (CBS + IBS estadual + IBS municipal) da tabela de referência. Em centavos, ou nulo.
 */
export function projetar2027(p: PendenciaNova, ref: AliquotaDeReferencia | null): bigint | null {
  if (ref === null) return null;
  if (p.codigo !== "base_diferente" && p.codigo !== "desconto_fora_da_base") return null;
  if (p.impactoCentavos === null) return null;
  const soma = escalar(ref.cbs) + escalar(ref.ibsEstadual) + escalar(ref.ibsMunicipal);
  // impacto (centavos) vezes a soma (em percentual), dividido por 100, com meio para cima
  const divisor = POTENCIA * 100n;
  return (absoluto(p.impactoCentavos) * soma + divisor / 2n) / divisor;
}
