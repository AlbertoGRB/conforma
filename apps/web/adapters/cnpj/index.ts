import { criarCacheCnpj } from "@/adapters/supabase/cache-cnpj";
import { comCache } from "./cache";
import { criarConsultaCnpj, fontesPadrao } from "./cadeia";

const TRES_SEGUNDOS = 3000;

/** A consulta de verdade: três fontes em cadeia, 3 s em cada uma, cache de 7 dias no banco. */
export function criarConsultaCnpjReal(agora: () => Date = () => new Date()) {
  const base = criarConsultaCnpj({
    fontes: fontesPadrao((url, inicio) => fetch(url, inicio), {
      brasilapi: process.env.CNPJ_URL_BRASILAPI || undefined,
      opencnpj: process.env.CNPJ_URL_OPENCNPJ || undefined,
      minhareceita: process.env.CNPJ_URL_MINHA_RECEITA || undefined,
    }),
    tempoMaximoMs: TRES_SEGUNDOS,
    agora,
  });
  return comCache(base, criarCacheCnpj(), agora);
}
