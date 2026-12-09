import type { ClienteDoBanco } from "../base.ts";
import { ErroTemporario } from "../fila.ts";
import type { RepositorioDeTabelas } from "./portas.ts";

/** Erro do banco é passageiro: a mensagem volta para a fila. Nada do erro vai para o log. */
export function criarRepositorioDeTabelas(banco: ClienteDoBanco): RepositorioDeTabelas {
  return {
    async versaoGravada() {
      const { data, error } = await banco
        .from("classificacao_versao")
        .select("chave")
        .maybeSingle();
      if (error) throw new ErroTemporario("banco indisponível", 300);
      return data?.chave ?? null;
    },

    async trocar(t) {
      const { data, error } = await banco.rpc("trocar_tabelas_do_motor", {
        versao: t.versao,
        classificacoes: t.classificacoes,
        ncms: t.ncms,
        nbs: t.nbs,
        vinculos: t.vinculosNbs,
      });
      if (error) throw new ErroTemporario("banco indisponível", 300);
      return data === true;
    },
  };
}
