/**
 * Módulo de mensagens do worker (spec 016): a fila `mensagens` (envio), a fila `whatsapp_eventos`
 * (queda, entrega, leitura e resposta automática) e as rotinas `apagar_texto_mensagem` e `conferir_whatsapp`.
 *
 * O envio por WhatsApp usa o mesmo cliente da Evolution do web (`apps/web/adapters/evolution/cliente.ts`),
 * que não depende do Next: um arquivo só para as duas pontas.
 */
import { criarCanalEvolution } from "../../../web/adapters/evolution/cliente.ts";
import { exigirVariavel } from "../ambiente.ts";
import type { ModuloDoWorker, MontarModulo } from "../base.ts";
import type { ContextoDoModulo } from "./contexto.ts";
import { consumidorDeMensagens } from "./envio.ts";
import { consumidorDeEventos } from "./eventos.ts";
import type { DependenciasDeMensagens } from "./portas.ts";
import { criarRepositorioMensagens } from "./repositorio.ts";
import { rotinasDeMensagens } from "./rotinas.ts";
import { criarEnviadorSmtp } from "./smtp.ts";

export function montarComDependencias(
  contexto: Omit<ContextoDoModulo, "d">,
  d: DependenciasDeMensagens,
): ModuloDoWorker {
  const c: ContextoDoModulo = { ...contexto, d };
  return {
    consumidores: [consumidorDeMensagens(c), consumidorDeEventos(c)],
    rotinas: rotinasDeMensagens(c),
  };
}

/** Cria na primeira vez que alguém usa: o worker sobe sem Evolution nem SMTP configurados. */
function preguicoso<T>(criar: () => T): () => T {
  let instancia: T | null = null;
  return () => (instancia ??= criar());
}

export const montar: MontarModulo = (base) =>
  montarComDependencias(
    { fila: base.fila, mensageiro: base.mensageiro, agora: base.agora, log: base.log },
    {
      repo: criarRepositorioMensagens(base.banco),
      canal: preguicoso(() =>
        criarCanalEvolution({
          url: exigirVariavel("EVOLUTION_URL"),
          chaveApi: exigirVariavel("EVOLUTION_API_KEY"),
        }),
      ),
      email: preguicoso(criarEnviadorSmtp),
      aleatorio: Math.random,
      segredoDoDestino: exigirVariavel("DESTINO_HASH_SEGREDO"),
    },
  );
