import { z } from "zod";
import { criarCanalEvolution } from "../../../web/adapters/evolution/cliente.ts";
import { criarClienteDoAsaas, type PortaAsaas } from "../../../web/adapters/asaas/cliente.ts";
import { exigirVariavel } from "../ambiente.ts";
import type { MontarModulo } from "../base.ts";
import { definirConsumidor } from "../fila.ts";
import { criarAvisador } from "./avisos.ts";
import { criarRepositorioDeCobranca } from "./repositorio.ts";
import { criarServicoDeCobranca } from "./servico.ts";

const esquemaDoEvento = z.strictObject({ eventoId: z.string().min(1).max(100) });

/** Fila `cobranca` (eventos do Asaas) e as rotinas diárias de situação da conta (spec 008). */
export const montar: MontarModulo = (base) => {
  const repositorio = criarRepositorioDeCobranca(base.banco);
  let asaas: PortaAsaas | null = null;
  let evolution: ReturnType<typeof criarCanalEvolution> | null = null;
  const servico = criarServicoDeCobranca({
    repositorio,
    asaas: () =>
      (asaas ??= criarClienteDoAsaas({
        url: exigirVariavel("ASAAS_URL"),
        chave: exigirVariavel("ASAAS_API_KEY"),
      })),
    evolution: () =>
      (evolution ??= criarCanalEvolution({
        url: exigirVariavel("EVOLUTION_URL"),
        chaveApi: exigirVariavel("EVOLUTION_API_KEY"),
      })),
    avisar: criarAvisador({ repositorio, mensageiro: base.mensageiro, log: base.log }),
    agora: base.agora,
    log: base.log,
  });

  return {
    consumidores: [
      definirConsumidor({
        fila: "cobranca",
        esquema: esquemaDoEvento,
        // a busca no Asaas tem timeout de 10 s; sobra tempo para a conta e os avisos
        visibilidadeSegundos: 60,
        async processar({ eventoId }) {
          await servico.processarEvento(eventoId);
        },
      }),
    ],
    rotinas: servico.rotinas,
  };
};
