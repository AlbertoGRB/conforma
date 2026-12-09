/** Valores só do e2e, usados pelo `playwright.config.ts` (servidor) e pelos testes (cliente). */
export const SEGREDO_DO_EMAIL_DE_ENTRADA = "segredo-de-teste-do-email-de-entrada";
export const DOMINIO_DO_EMAIL_DE_ENTRADA = "e2e.test";
/** Mesmo valor no web e no worker: o hash do destino das mensagens tem de bater nos dois. */
export const SEGREDO_DO_HASH_DE_DESTINO = "segredo-de-teste-do-hash-de-destino";
