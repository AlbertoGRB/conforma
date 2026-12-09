import { definirRota } from "@/server/definir-rota";
import { buscarClassificacoes } from "@/server/ferramentas/servico";
import { ok } from "@/server/respostas";
import { buscarClassificacoesConsulta } from "@/shared/contratos/v1-ferramentas";

// Leitura pública das tabelas já copiadas do motor: sem sessão, por IP, e nunca chama o motor.
export const GET = definirRota(
  { publica: true, limite: "ferramentas", consulta: buscarClassificacoesConsulta },
  async ({ consulta }) => ok(await buscarClassificacoes(consulta.busca)),
);
