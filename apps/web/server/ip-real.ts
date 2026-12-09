/**
 * O Railway coloca o IP de quem chegou em `x-real-ip` e acrescenta o endereço ao fim de
 * `x-forwarded-for`. Só o que o proxy escreveu vale: o começo da lista pode ser forjado.
 */
export function ipReal(req: Request): string {
  const real = req.headers.get("x-real-ip")?.trim();
  if (real) return real;
  const encadeado = req.headers.get("x-forwarded-for");
  const ultimo = encadeado?.split(",").at(-1)?.trim();
  return ultimo || "desconhecido";
}
