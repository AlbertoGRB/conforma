import { criarClienteDoAsaas, type PortaAsaas } from "@/adapters/asaas/cliente";
import {
  criarAssinaturasPeloServidor,
  criarEventosDoAsaas,
  criarLeituraDoPlano,
} from "@/adapters/supabase/repositorio-plano";
import { exigirVariavel } from "../ambiente";
import type { DependenciasDoPlano } from "./portas";

/** Só o servidor de verdade passa por aqui; os testes montam as dependências à mão. */
export function montarDependenciasReaisDoPlano(): DependenciasDoPlano {
  let asaas: PortaAsaas | null = null;
  return {
    leitura: criarLeituraDoPlano(),
    assinaturas: criarAssinaturasPeloServidor(),
    eventos: criarEventosDoAsaas(),
    asaas: () =>
      (asaas ??= criarClienteDoAsaas({
        url: exigirVariavel("ASAAS_URL"),
        chave: exigirVariavel("ASAAS_API_KEY"),
      })),
    tokenDoWebhook: () => exigirVariavel("ASAAS_WEBHOOK_TOKEN"),
  };
}
