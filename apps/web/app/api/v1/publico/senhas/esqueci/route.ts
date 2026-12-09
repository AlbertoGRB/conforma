import { definirRota } from "@/server/definir-rota";
import { aceito } from "@/server/respostas";
import { esqueciSenha } from "@/server/servicos/acesso";
import { esqueciSenhaEntrada } from "@/shared/contratos/v1";

export const POST = definirRota(
  { publica: true, limite: "esqueci_senha", corpo: esqueciSenhaEntrada },
  async ({ ip, corpo }) => aceito(await esqueciSenha(ip, corpo)),
);
