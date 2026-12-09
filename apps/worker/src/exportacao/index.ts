import type { MontarModulo } from "../base.ts";
import { criarArmazenamentoDaExportacao, criarRepositorioDaExportacao } from "./repositorio.ts";
import { criarServicoDaExportacao } from "./servico.ts";

/**
 * Exportação de dados do escritório (spec 020). Sem fila própria: o pedido chega pela fila `rotinas`
 * (`gerar_exportacoes`) e a expiração roda pelo pg_cron (`expirar_exportacoes`, desligada até o deploy).
 */
export const montar: MontarModulo = (base) => ({
  consumidores: [],
  rotinas: criarServicoDaExportacao({
    repositorio: criarRepositorioDaExportacao(base.banco),
    armazenamento: criarArmazenamentoDaExportacao(base.banco),
    agora: base.agora,
    log: base.log,
  }).rotinas,
});
