import type { Json } from "../../../web/adapters/supabase/tipos-banco.ts";
import type { ClienteDoBanco } from "../base.ts";
import { ErroTemporario } from "../fila.ts";
import type {
  ArmazenamentoDoRelatorio,
  ContextoDoRelatorio,
  RepositorioDoRelatorio,
} from "./portas.ts";

/** Erro do banco é passageiro: a mensagem volta para a fila. Nada do erro vai para o log. */
function conferir<T>(resposta: { data: T; error: { code?: string } | null }): T {
  if (resposta.error) throw new ErroTemporario("banco indisponível", 30);
  return resposta.data;
}

export function criarRepositorioDoRelatorio(banco: ClienteDoBanco): RepositorioDoRelatorio {
  return {
    async contexto(id) {
      const bruto = conferir(await banco.rpc("contexto_do_relatorio", { p_relatorio: id }));
      return bruto ? (bruto as unknown as ContextoDoRelatorio) : null;
    },
    async iniciar(id) {
      return conferir(await banco.rpc("iniciar_relatorio", { p_relatorio: id })) === true;
    },
    async concluir(id, pdf, dados) {
      return (
        conferir(
          await banco.rpc("concluir_relatorio", {
            p_relatorio: id,
            p_caminho: pdf.caminho,
            p_tamanho: pdf.tamanho,
            p_paginas: pdf.paginas,
            p_duracao_ms: pdf.duracaoMs,
            p_dados: dados as unknown as Json,
          }),
        ) === true
      );
    },
    async falhar(id, motivo) {
      conferir(await banco.rpc("falhar_relatorio", { p_relatorio: id, p_motivo: motivo }));
    },
    async limpar(limite) {
      const linhas = conferir(await banco.rpc("limpar_relatorios", { p_limite: limite })) ?? [];
      return linhas.map((l) => ({ relatorioId: l.relatorio_id, caminho: l.caminho }));
    },
    async orfaos(limite) {
      const linhas = conferir(await banco.rpc("relatorios_orfaos", { p_limite: limite })) ?? [];
      return linhas.map((l) => l.caminho);
    },
    async marcarApagados(ids) {
      conferir(await banco.rpc("marcar_relatorios_apagados", { p_relatorios: ids }));
    },
  };
}

/** Buckets privados pelo cliente com service_role. Falha de rede ou do Storage é passageira. */
export function criarArmazenamentoDoRelatorio(banco: ClienteDoBanco): ArmazenamentoDoRelatorio {
  return {
    async lerLogo(caminho) {
      const { data, error } = await banco.storage.from("marcas").download(caminho);
      if (error || !data) return null;
      return new Uint8Array(await data.arrayBuffer());
    },
    async gravar(caminho, bytes) {
      const { error } = await banco.storage
        .from("relatorios")
        .upload(caminho, bytes, { contentType: "application/pdf", upsert: true });
      if (error) throw new Error("gravação no Storage falhou");
    },
    async apagar(caminhos) {
      if (caminhos.length === 0) return;
      const { error } = await banco.storage.from("relatorios").remove(caminhos);
      if (error) throw new ErroTemporario("armazenamento indisponível", 60);
    },
  };
}
