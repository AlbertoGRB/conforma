import { createClient } from "@supabase/supabase-js";
import type { ClienteDoBanco } from "../base.ts";
import { exigirVariavel } from "../ambiente.ts";
import type { MensagemDaFila, NomeFila, PortaFila } from "../fila.ts";

/** O worker é um dos dois lugares onde a service_role existe (o outro é adapters/supabase/admin.ts). */
export function criarClienteDoBanco(): ClienteDoBanco {
  return createClient(exigirVariavel("SUPABASE_URL"), exigirVariavel("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** As filas pgmq pelas funções public.fila_* (migração 20261125000000_filas.sql). */
export function criarFilaPeloBanco(banco: ClienteDoBanco): PortaFila {
  async function chamar<T>(
    promessa: PromiseLike<{ data: T | null; error: { message: string } | null }>,
  ): Promise<T> {
    const { data, error } = await promessa;
    if (error) throw new Error(`fila: ${error.message}`);
    return data as T;
  }
  return {
    async enviar(fila: NomeFila, mensagem, atrasoSegundos = 0) {
      return chamar<number>(
        banco.rpc("fila_enviar", {
          fila,
          mensagem: mensagem as never,
          atraso_segundos: atrasoSegundos,
        }),
      );
    },
    async ler(fila, visibilidadeSegundos, quantidade): Promise<MensagemDaFila[]> {
      const linhas = await chamar<
        { id: number; tentativas: number; enfileirada_em: string; mensagem: unknown }[]
      >(banco.rpc("fila_ler", { fila, visibilidade_segundos: visibilidadeSegundos, quantidade }));
      return (linhas ?? []).map((l) => ({
        id: l.id,
        tentativas: l.tentativas,
        enfileiradaEm: l.enfileirada_em,
        mensagem: l.mensagem,
      }));
    },
    async apagar(fila, id) {
      await chamar(banco.rpc("fila_apagar", { fila, id }));
    },
    async arquivar(fila, id) {
      await chamar(banco.rpc("fila_arquivar", { fila, id }));
    },
    async adiar(fila, id, segundos) {
      await chamar(banco.rpc("fila_adiar", { fila, id, atraso_segundos: segundos }));
    },
  };
}
