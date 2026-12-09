import { criarCaixaCloudflare } from "@/adapters/caixa-entrada/cloudflare";
import { criarArmazenamentoDeEntrada } from "@/adapters/supabase/armazenamento-entrada";
import { criarRepositorioDeEntrada } from "@/adapters/supabase/repositorio-entrada";
import { criarServidorDeEntrada } from "@/adapters/supabase/servidor-entrada";
import { emProducao, exigirVariavel } from "../ambiente";
import type { DependenciasDaEntrada } from "./portas";

/** Só o servidor de verdade passa por aqui; os testes montam as dependências à mão. */
export function montarDependenciasReaisDaEntrada(): DependenciasDaEntrada {
  return {
    entrada: criarRepositorioDeEntrada(),
    servidor: criarServidorDeEntrada(),
    armazenamento: criarArmazenamentoDeEntrada(),
    caixa: criarCaixaCloudflare({
      segredo: () => exigirVariavel("EMAIL_ENTRADA_SEGREDO"),
      agora: () => new Date(),
    }),
    dominioDoEmail: () =>
      emProducao()
        ? exigirVariavel("EMAIL_ENTRADA_DOMINIO")
        : process.env.EMAIL_ENTRADA_DOMINIO || "conforma.local",
  };
}
