import { definirRota } from "@/server/definir-rota";
import { ok } from "@/server/respostas";
import { descadastrarDoResumo } from "@/server/resumo/servico";
import { descadastrarDoResumoEntrada } from "@/shared/contratos/v1-resumo";

// POST e não GET: o token vai no corpo e nunca aparece em URL de log, e o leitor de links do
// e-mail não gasta o token só por abrir a página.
export const POST = definirRota(
  { publica: true, limite: "descadastro", corpo: descadastrarDoResumoEntrada },
  async ({ corpo }) => ok(await descadastrarDoResumo(corpo.token)),
);
