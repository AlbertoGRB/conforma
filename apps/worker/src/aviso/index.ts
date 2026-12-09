/** Módulo do aviso ao cliente no worker (spec 006): a fila `avisos` e a rotina `varrer_avisos`. */
import type { ModuloDoWorker, MontarModulo } from "../base.ts";
import { consumidorDoAviso, rotinaDeAvisos, type ContextoDoAviso } from "./envio.ts";
import { criarRepositorioDoAviso } from "./repositorio.ts";

export function montarComDependencias(c: ContextoDoAviso): ModuloDoWorker {
  return { consumidores: [consumidorDoAviso(c)], rotinas: rotinaDeAvisos(c) };
}

export const montar: MontarModulo = (base) =>
  montarComDependencias({
    repo: criarRepositorioDoAviso(base.banco),
    mensageiro: base.mensageiro,
    fila: base.fila,
    agora: base.agora,
    log: base.log,
  });
