import { emProducao } from "@/server/ambiente";

/** O cookie da sessão nunca é legível pelo navegador: só o servidor lê e grava. */
export function opcoesDoCookie() {
  return { httpOnly: true, secure: emProducao(), sameSite: "lax", path: "/" } as const;
}
