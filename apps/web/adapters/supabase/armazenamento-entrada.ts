import type { ArmazenamentoDeEntrada } from "@/server/entrada/portas";
import { clienteAdmin } from "./admin";

const BUCKET_DA_ENTRADA = "entrada";
const BUCKET_DO_XML = "xml";
const BUCKET_DAS_MARCAS = "marcas";
const UMA_HORA = 3600;

/** Buckets privados: só o service_role lê e escreve, e a pessoa recebe URL assinada de curta duração. */
export function criarArmazenamentoDeEntrada(): ArmazenamentoDeEntrada {
  const entrada = () => clienteAdmin().storage.from(BUCKET_DA_ENTRADA);
  return {
    // O Storage fixa a validade da URL de upload em 2 horas; os 10 minutos da spec valem para a tela
    // e para o lote, que só segue para a fila uma vez, com `lote_enviado`.
    async urlDeEnvio(caminho) {
      const { data, error } = await entrada().createSignedUploadUrl(caminho);
      if (error || !data) throw new Error("URL de envio indisponível");
      return data.signedUrl;
    },

    async guardar(caminho, conteudo, tipo) {
      const { error } = await entrada().upload(caminho, conteudo, {
        contentType: tipo,
        upsert: false,
      });
      if (error) throw new Error("gravação no Storage falhou");
    },

    async copiar(de, para) {
      const { error } = await entrada().copy(de, para);
      if (error) throw new Error("cópia no Storage falhou");
    },

    async remover(caminhos) {
      if (caminhos.length === 0) return;
      await entrada().remove(caminhos);
    },

    async urlDoXml(caminho, segundos) {
      const { data, error } = await clienteAdmin()
        .storage.from(BUCKET_DO_XML)
        .createSignedUrl(caminho, segundos);
      if (error || !data) throw new Error("URL do XML indisponível");
      return data.signedUrl;
    },

    async urlDoLogo(caminho) {
      const { data, error } = await clienteAdmin()
        .storage.from(BUCKET_DAS_MARCAS)
        .createSignedUrl(caminho, UMA_HORA);
      return error || !data ? null : data.signedUrl;
    },
  };
}
