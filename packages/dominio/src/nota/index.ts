// Os tipos são o contrato congelado da spec; as funções ficam ao lado, nesta pasta.
export type * from "./tipos.ts";
export { conferirAssinatura } from "./assinatura.ts";
export { TAMANHO_MAXIMO } from "./entrada-segura.ts";
export { lerNota, VERSAO_LEITOR } from "./ler-nota.ts";
export { mascararChave } from "./mascarar-chave.ts";
