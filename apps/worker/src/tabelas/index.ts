import {
  criarLeitorDeDadosAbertos,
  lerConfig,
  type LeitorDeDadosAbertos,
} from "@conforma/motor-receita";
import type { MontarModulo } from "../base.ts";
import { criarRepositorioDeTabelas } from "./repositorio.ts";
import { criarRotinasDeTabelas } from "./servico.ts";

/** Rotina diária que copia as tabelas de classificação do motor para o banco (spec 009). Sem fila própria. */
export const montar: MontarModulo = (base) => {
  let leitor: LeitorDeDadosAbertos | null = null;
  return {
    consumidores: [],
    rotinas: criarRotinasDeTabelas({
      repositorio: criarRepositorioDeTabelas(base.banco),
      leitor: {
        versao: () => (leitor ??= criarLeitorDeDadosAbertos(lerConfig())).versao(),
        tabelas: (data) => (leitor ??= criarLeitorDeDadosAbertos(lerConfig())).tabelas(data),
      },
      agora: base.agora,
      log: base.log,
    }),
  };
};
