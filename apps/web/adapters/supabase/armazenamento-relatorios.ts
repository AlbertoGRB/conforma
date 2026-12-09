import type { ArmazenamentoDeRelatorios } from "@/server/relatorio/portas";
import { clienteAdmin } from "./admin";

const BUCKET = "relatorios";

/** Bucket privado, sem política para `authenticated`: só o service_role lê e apaga. */
export function criarArmazenamentoDeRelatorios(): ArmazenamentoDeRelatorios {
  return {
    async urlAssinada(caminho, segundos) {
      const { data, error } = await clienteAdmin()
        .storage.from(BUCKET)
        .createSignedUrl(caminho, segundos);
      if (error || !data) throw new Error("URL do relatório indisponível");
      return data.signedUrl;
    },
    async apagar(caminho) {
      const { error } = await clienteAdmin().storage.from(BUCKET).remove([caminho]);
      if (error) throw new Error("remoção no Storage falhou");
    },
  };
}
