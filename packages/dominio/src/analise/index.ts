// Contrato congelado da spec 004 (tipos, listas fechadas e catálogo) e a lógica pura da análise.
export * from "./tipos.ts";
export { CATALOGO, CATALOGO_DE_MOTIVOS } from "./catalogo.ts";
export { ATIVIDADES_SIMPLES } from "./atividades-simples.ts";
export type { AtividadeDoSimples } from "./atividades-simples.ts";
export * from "./decimal.ts";
export { chaveDaCausa, chaveValida, TAMANHO_MAXIMO_DA_CHAVE } from "./chave-da-causa.ts";
export type { ContextoDaChave, QuemDeclarou } from "./chave-da-causa.ts";
export { CAMPOS_DE_DADOS, dadosLimpos, validarDados } from "./dados.ts";
export type { ResultadoDaValidacao } from "./dados.ts";
export { descrever } from "./descrever.ts";
export { buracosDeNumeracao } from "./numeracao.ts";
export { analiseDesatualizada, chaveDaVersaoDoMotor } from "./versao.ts";
export { projetar2027 } from "./projecao.ts";
export { entradaHash } from "./entrada-hash.ts";
export { analisarNota, leitorAtualizado, usaMotorDoSimples } from "./analisar-nota.ts";
