import type { DadosCnpj } from "@conforma/dominio/cnpj";
import type { CacheCnpj } from "@/adapters/cnpj/cache";
import { clienteAdmin } from "./admin";

/** `cache_cnpj` é global e sem política: só o servidor, com a service_role, lê e grava. */
export function criarCacheCnpj(): CacheCnpj {
  return {
    async ler(cnpj) {
      const { data, error } = await clienteAdmin()
        .from("cache_cnpj")
        .select("dados, consultado_em")
        .eq("cnpj", cnpj)
        .maybeSingle();
      if (error || !data) return null;
      return { dados: data.dados as DadosCnpj, consultadoEm: new Date(data.consultado_em) };
    },
    async gravar(cnpj, dados, agora) {
      const { error } = await clienteAdmin()
        .from("cache_cnpj")
        .upsert({ cnpj, dados, fonte: dados.fonte, consultado_em: agora.toISOString() });
      if (error) throw new Error("cache do CNPJ indisponível");
    },
  };
}
