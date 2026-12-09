/**
 * Linguagem para o dono: título e orientação fixos para os 12 códigos da 004. Nenhum texto leva
 * algarismo nem código técnico. Código novo da 004 sem linha aqui cai no texto do catálogo.
 * Trocar um texto é mudar `VERSAO_DO_MODELO`.
 */
import type { CodigoDePendencia } from "../analise/index.ts";

export const TEXTOS_LEIGOS: Record<CodigoDePendencia, { titulo: string; comoCorrigir: string }> = {
  xml_fora_do_leiaute: {
    titulo: "Arquivo da nota fora do padrão",
    comoCorrigir:
      "O arquivo não segue o formato oficial. Peça ao emissor o arquivo original, sem alterações do sistema.",
  },
  grupo_ibscbs_ausente: {
    titulo: "Nota sem os campos do novo imposto",
    comoCorrigir:
      "A nota saiu sem as informações de CBS e IBS. O cadastro do produto ou do serviço no sistema precisa ser completado.",
  },
  classificacao_incompativel: {
    titulo: "Produto ou serviço com a classificação do imposto errada",
    comoCorrigir:
      "O cadastro tem uma classificação que a Receita não aceita para este item. O escritório indica a correta.",
  },
  indicador_incompativel: {
    titulo: "Tipo de operação do serviço não confere",
    comoCorrigir: "O tipo de operação escolhido no cadastro do serviço não serve para ele.",
  },
  local_incidencia_diferente: {
    titulo: "Imposto lançado para a cidade errada",
    comoCorrigir:
      "O município usado no imposto não é o que as regras indicam. Confira o endereço da nota.",
  },
  base_diferente: {
    titulo: "Valor sobre o qual o imposto é calculado está errado",
    comoCorrigir:
      "O sistema monta a base de forma diferente da Receita. A regra de montagem precisa ser ajustada.",
  },
  desconto_fora_da_base: {
    titulo: "Desconto lançado do jeito errado",
    comoCorrigir:
      "O desconto não foi abatido do valor que paga imposto. Configure o sistema para abater.",
  },
  ibs_esfera_errada: {
    titulo: "Imposto dividido errado entre estado e município",
    comoCorrigir:
      "O sistema inverteu as partes do estado e do município. O cadastro de município e estado precisa ser revisto.",
  },
  ibs_diferente: {
    titulo: "IBS do item diferente do cálculo oficial",
    comoCorrigir: "A alíquota ou a classificação do item no sistema está diferente da oficial.",
  },
  cbs_diferente: {
    titulo: "CBS do item diferente do cálculo oficial",
    comoCorrigir: "A alíquota ou a classificação do item no sistema está diferente da oficial.",
  },
  arredondamento_um_centavo: {
    titulo: "Diferença de um centavo no arredondamento",
    comoCorrigir:
      "O sistema arredonda de um jeito diferente do oficial. Aparece na fiscalização, mas o valor é mínimo.",
  },
  total_nao_fecha: {
    titulo: "Total da nota não bate com a soma dos itens",
    comoCorrigir:
      "Pode causar rejeição da nota pela Sefaz. O sistema soma o total de um jeito diferente da soma dos itens.",
  },
};
