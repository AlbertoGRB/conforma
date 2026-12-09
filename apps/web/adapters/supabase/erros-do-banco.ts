import { ErroDeBanco } from "@/server/erros";

type RespostaDoBanco<T> = {
  data: T;
  error: { code?: string; message?: string } | null;
};

/** Traduz o que o Postgres recusou; nunca repassa a mensagem, que pode trazer o valor do campo. */
export function conferir<T>(resposta: RespostaDoBanco<T>): T {
  const erro = resposta.error;
  if (!erro) return resposta.data;
  switch (erro.code) {
    case "23505":
      throw new ErroDeBanco("duplicado");
    case "23503":
    case "23514":
    case "22P02":
      throw new ErroDeBanco("referencia");
    case "42501":
      throw new ErroDeBanco("permissao");
    case "P0001":
      throw new ErroDeBanco("regra");
    default:
      throw new Error(`consulta falhou (${erro.code ?? "sem código"})`);
  }
}

export function conferirExistente<T>(resposta: RespostaDoBanco<T | null>): NonNullable<T> {
  const dado = conferir(resposta);
  if (dado === null) throw new Error("consulta sem retorno");
  return dado as NonNullable<T>;
}
