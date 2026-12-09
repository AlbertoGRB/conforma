import { definirRota } from "@/server/definir-rota";
import { semConteudo } from "@/server/respostas";
import { sair } from "@/server/servicos/acesso";

export const DELETE = definirRota({ semEscritorio: true, limite: "escrita" }, async () => {
  await sair();
  return semConteudo();
});
