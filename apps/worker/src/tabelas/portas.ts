import type { TabelasParaGravar } from "@conforma/dominio/classificacao";

/** O que a rotina precisa do banco. Os testes trocam por um falso. */
export interface RepositorioDeTabelas {
  /** A chave da versão do motor de onde vêm as tabelas gravadas; nula antes da primeira cópia. */
  versaoGravada(): Promise<string | null>;
  /** Troca tudo numa transação. Devolve false se a versão já estava gravada (outra cópia chegou antes). */
  trocar(tabelas: TabelasParaGravar): Promise<boolean>;
}
