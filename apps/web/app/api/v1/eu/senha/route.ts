import { definirRota } from "@/server/definir-rota";
import { semConteudo } from "@/server/respostas";
import { trocarSenha } from "@/server/servicos/acesso";
import { novaSenhaEntrada } from "@/shared/contratos/v1";

export const PATCH = definirRota(
  { semEscritorio: true, limite: "escrita", corpo: novaSenhaEntrada },
  async ({ corpo }) => {
    await trocarSenha(corpo.senha);
    return semConteudo();
  },
);
