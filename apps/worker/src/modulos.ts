import { z } from "zod";
import type { BaseDoWorker } from "./base.ts";
import { montar as montarAviso } from "./aviso/index.ts";
import { montar as montarCobranca } from "./cobranca/index.ts";
import { montar as montarAnalise } from "./analise/index.ts";
import { montar as montarEntrada } from "./entrada/index.ts";
import { montar as montarExportacao } from "./exportacao/index.ts";
import { consumidorDeRotinas, type ConsumidorRegistrado } from "./fila.ts";
import { montar as montarMensagens } from "./mensagens/index.ts";
import { montar as montarRelatorio } from "./relatorio/index.ts";
import { montar as montarTabelas } from "./tabelas/index.ts";
import { montar as montarResumo } from "./resumo/index.ts";

const MODULOS = [
  montarEntrada,
  montarCobranca,
  montarMensagens,
  montarAnalise,
  montarAviso,
  montarRelatorio,
  montarExportacao,
  montarTabelas,
  montarResumo,
];

const esquemaDaRotina = z.strictObject({
  rotina: z.string().min(1).max(60),
  idRequisicao: z.string().max(100).optional(),
});

/** Junta os consumidores de todos os módulos e um consumidor só para a fila `rotinas`. */
export function montarConsumidores(base: BaseDoWorker): ConsumidorRegistrado[] {
  const modulos = MODULOS.map((montar) => montar(base));
  const rotinas: Record<string, (typeof modulos)[number]["rotinas"][string]> = {};
  for (const modulo of modulos) {
    for (const [nome, rotina] of Object.entries(modulo.rotinas)) {
      if (rotinas[nome]) throw new Error(`rotina registrada duas vezes: ${nome}`);
      rotinas[nome] = rotina;
    }
  }
  return [...modulos.flatMap((m) => m.consumidores), consumidorDeRotinas(rotinas, esquemaDaRotina)];
}
