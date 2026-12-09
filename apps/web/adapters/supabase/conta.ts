import type { PortaConta } from "@/server/portas";
import { conferir } from "./erros-do-banco";
import { clienteAdmin } from "./admin";
import type { ClienteDoBanco } from "./servidor";

/**
 * A situação da conta é pedida também por rota sem sessão (link de envio, e-mail de entrada), onde o
 * cliente da pessoa não existe: por padrão vale a service_role. Quem chama já tem o escritório
 * confirmado (sessão, token do link ou apelido do e-mail), nunca um valor vindo do corpo.
 */
export function criarContaPeloBanco(
  obterBanco: () => Promise<ClienteDoBanco> = async () => clienteAdmin(),
): PortaConta {
  return {
    async situacao(escritorioId) {
      const banco = await obterBanco();
      const situacao = conferir(await banco.rpc("situacao_da_conta", { escritorio: escritorioId }));
      // Sem assinatura a conta não existe: falha fechada em vez de liberar a escrita.
      if (!situacao) throw new Error("escritório sem assinatura");
      return situacao;
    },
    async cabeNoPlano(escritorioId, o) {
      const banco = await obterBanco();
      return (
        conferir(await banco.rpc("cabe_no_plano", { escritorio: escritorioId, o_que: o })) === true
      );
    },
  };
}
