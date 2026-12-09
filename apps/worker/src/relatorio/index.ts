import { z } from "zod";
import type { MontarModulo } from "../base.ts";
import { definirConsumidor } from "../fila.ts";
import { criarGeradorDePdf } from "./gerador.ts";
import { criarArmazenamentoDoRelatorio, criarRepositorioDoRelatorio } from "./repositorio.ts";
import { criarServicoDoRelatorio } from "./servico.ts";

const esquemaDoRelatorio = z.strictObject({
  relatorioId: z.uuid(),
  escritorioId: z.uuid(),
  idRequisicao: z.string().max(100),
});

const CONCORRENCIA_PADRAO = 2;

function concorrencia(): number {
  const n = Number(process.env["RELATORIO_CONCORRENCIA"]);
  return Number.isInteger(n) && n >= 1 && n <= 8 ? n : CONCORRENCIA_PADRAO;
}

/** Fila `relatorios` (spec 007): um laço por unidade de concorrência, e a rotina de retenção. */
export const montar: MontarModulo = (base) => {
  const servico = criarServicoDoRelatorio({
    repositorio: criarRepositorioDoRelatorio(base.banco),
    armazenamento: criarArmazenamentoDoRelatorio(base.banco),
    gerador: criarGeradorDePdf(),
    agora: base.agora,
    log: base.log,
  });
  return {
    consumidores: Array.from({ length: concorrencia() }, () =>
      definirConsumidor({
        fila: "relatorios",
        esquema: esquemaDoRelatorio,
        visibilidadeSegundos: 90,
        maxTentativas: 6,
        async processar(mensagem, contexto) {
          await servico.processar(mensagem, contexto);
        },
      }),
    ),
    rotinas: servico.rotinas,
  };
};
