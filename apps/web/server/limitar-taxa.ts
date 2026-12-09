import { dependencias } from "./dependencias";
import { ErroDeRota } from "./erros";
import { LIMITES, type NomeRegra } from "./limites";

/** 429 LIMITE quando a chave passou do máximo da regra. A contagem fica no Postgres, valendo entre instâncias. */
export async function limitarTaxa(regra: NomeRegra, chave: string): Promise<void> {
  const d = await dependencias();
  const { maximo, janelaSegundos } = LIMITES[regra];
  const resultado = await d.consumirLimite(`${regra}:${chave}`, maximo, janelaSegundos);
  if (resultado.permitido) return;
  const segundos = Math.max(
    1,
    Math.ceil((resultado.reiniciaEm.getTime() - d.agora().getTime()) / 1000),
  );
  throw new ErroDeRota("LIMITE", "Muitas tentativas. Tente de novo em instantes.", undefined, {
    "Retry-After": String(segundos),
    "RateLimit-Limit": String(maximo),
    "RateLimit-Remaining": String(Math.max(0, resultado.restante)),
    "RateLimit-Reset": String(segundos),
  });
}
