import type { ArmazenamentoDeExportacoes } from "@/server/exportacao/portas";
import { clienteAdmin } from "./admin";

const BUCKET = "exportacoes";

/** Bucket privado, sem política para `authenticated`: só o service_role assina e lê. */
export function criarArmazenamentoDeExportacoes(): ArmazenamentoDeExportacoes {
  return {
    async urlAssinada(caminho, segundos) {
      const { data, error } = await clienteAdmin()
        .storage.from(BUCKET)
        .createSignedUrl(caminho, segundos);
      if (error || !data) throw new Error("URL da exportação indisponível");
      return data.signedUrl;
    },
  };
}
