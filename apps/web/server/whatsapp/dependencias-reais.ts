import { randomBytes } from "node:crypto";
import { criarCanalEvolutionDoAmbiente } from "@/adapters/evolution";
import { clienteAdmin } from "@/adapters/supabase/admin";
import { conferir } from "@/adapters/supabase/erros-do-banco";
import { criarRepositorioWhatsapp } from "@/adapters/supabase/repositorio-whatsapp";
import { exigirVariavel } from "../ambiente";
import type { DependenciasDaWhatsapp } from "./portas";

/** Só o servidor de verdade passa por aqui. A Evolution só é tocada quando alguém pede QR, teste ou desconexão. */
export function montarDependenciasReaisDaWhatsapp(): DependenciasDaWhatsapp {
  let canal: ReturnType<typeof criarCanalEvolutionDoAmbiente> | null = null;
  const doCanal = () => (canal ??= criarCanalEvolutionDoAmbiente());
  return {
    repositorio: criarRepositorioWhatsapp(),
    canal: {
      criarInstancia: (nome, webhook) => doCanal().criarInstancia(nome, webhook),
      qrCode: (instancia) => doCanal().qrCode(instancia),
      situacao: (instancia) => doCanal().situacao(instancia),
      enviarTexto: (instancia, telefone, texto) =>
        doCanal().enviarTexto(instancia, telefone, texto),
      desconectar: (instancia) => doCanal().desconectar(instancia),
    },
    filas: {
      async enviar(fila, mensagem, atrasoSegundos = 0) {
        conferir(
          await clienteAdmin().rpc("fila_enviar", {
            fila,
            mensagem: mensagem as never,
            atraso_segundos: atrasoSegundos,
          }),
        );
      },
    },
    novoSegredo: () => randomBytes(32).toString("base64url"),
    novoNomeDeInstancia: () => `conforma-${randomBytes(8).toString("hex")}`,
    segredoDoDestino: exigirVariavel("DESTINO_HASH_SEGREDO"),
  };
}
