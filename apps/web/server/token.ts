import { createHash, randomBytes } from "node:crypto";

export const novoToken = () => randomBytes(32).toString("base64url");

/** O banco guarda só este hash; o token em si vai uma vez, no e-mail do convite. */
export const hashDoToken = (token: string) => createHash("sha256").update(token).digest("hex");
