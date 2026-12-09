import { usePainelDoPlano } from "./use-plano";

/** A conta caiu para só leitura (suspensa, cancelada ou com o teste vencido)? Sem resposta ainda, não. */
export function useContaSomenteLeitura(): boolean {
  const painel = usePainelDoPlano();
  return painel.data?.conta.somenteLeitura ?? false;
}
