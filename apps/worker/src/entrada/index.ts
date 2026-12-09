import { z } from "zod";
import type { MontarModulo } from "../base.ts";
import { definirConsumidor } from "../fila.ts";
import { criarArmazenamentoDoWorker } from "./armazenamento.ts";
import { processarLote } from "./lote.ts";
import { criarRepositorioDeEntrada, criarRepositorioDeRotinas } from "./repositorio.ts";
import { criarRotinasDaEntrada } from "./rotinas.ts";

const esquemaDoLote = z.strictObject({
  loteId: z.uuid(),
  idRequisicao: z.string().max(100),
});

/** 5 min de leitura mais até 5 min de conferência de assinaturas, com folga. */
const VISIBILIDADE_EM_SEGUNDOS = 11 * 60;

/** Spec 003: a fila `lotes` e as rotinas de retenção e de pedido automático. */
export const montar: MontarModulo = (base) => {
  const repo = criarRepositorioDeEntrada(base.banco);
  const armazenamento = criarArmazenamentoDoWorker(base.banco);

  return {
    consumidores: [
      definirConsumidor({
        fila: "lotes",
        esquema: esquemaDoLote,
        visibilidadeSegundos: VISIBILIDADE_EM_SEGUNDOS,
        maxTentativas: 3,
        async processar(mensagem) {
          await processarLote({ repo, armazenamento, log: base.log, agora: base.agora }, mensagem);
        },
      }),
    ],
    rotinas: criarRotinasDaEntrada({
      repo: criarRepositorioDeRotinas(base.banco),
      armazenamento,
      mensageiro: base.mensageiro,
      log: base.log,
      agora: base.agora,
      urlPublica: () => (process.env["URL_PUBLICA"] ?? "http://localhost:3000").replace(/\/+$/, ""),
    }),
  };
};
