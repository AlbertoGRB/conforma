import type { CodigoDePendencia } from "../analise/index.ts";

/**
 * Um texto por código do catálogo da 004, escrito para quem emite a nota (nunca para o contador).
 * Sem algarismo: a guarda de saída da 017 recusa qualquer número, e a reserva imprime estes textos.
 * O conteúdo passa pelo contador do piloto na primeira rodada (decisão 4 da spec 006).
 */
export const TEXTOS_AO_CLIENTE: Record<CodigoDePendencia, { titulo: string; orientacao: string }> =
  {
    xml_fora_do_leiaute: {
      titulo: "O arquivo da nota não segue o leiaute oficial",
      orientacao:
        "Peça ao responsável pelo sistema de emissão que atualize o layout do XML para a versão vigente antes de emitir as próximas notas",
    },
    grupo_ibscbs_ausente: {
      titulo: "A nota saiu sem o grupo de IBS e CBS",
      orientacao:
        "O sistema de emissão precisa preencher o grupo de IBS e CBS em todos os itens das próximas notas",
    },
    classificacao_incompativel: {
      titulo: "Classificação do produto ou serviço não aceita",
      orientacao: "Corrija a classificação no cadastro do item e emita as próximas notas com ela",
    },
    indicador_incompativel: {
      titulo: "O indicador da operação não combina com o serviço",
      orientacao:
        "Revise no cadastro do serviço o indicador da operação e emita as próximas notas com o valor correto",
    },
    local_incidencia_diferente: {
      titulo: "O local de incidência do imposto está diferente do esperado",
      orientacao:
        "Confira no sistema de emissão o município onde o serviço é prestado e onde o imposto incide",
    },
    base_diferente: {
      titulo: "A base de cálculo da nota está diferente da calculada",
      orientacao:
        "Confira no sistema de emissão quais valores entram na base do imposto e ajuste a regra de cálculo",
    },
    desconto_fora_da_base: {
      titulo: "O desconto não saiu da base do imposto",
      orientacao: "O sistema precisa abater o desconto antes de calcular o IBS e a CBS",
    },
    ibs_esfera_errada: {
      titulo: "O IBS foi lançado na esfera errada, entre estado e município",
      orientacao:
        "Ajuste no sistema de emissão a divisão do IBS entre estado e município conforme o local da operação",
    },
    ibs_diferente: {
      titulo: "O valor do IBS está diferente do calculado",
      orientacao:
        "Confira no sistema de emissão a alíquota e a base usadas para o IBS e corrija a regra de cálculo",
    },
    cbs_diferente: {
      titulo: "O valor da CBS está diferente do calculado",
      orientacao:
        "Confira no sistema de emissão a alíquota e a base usadas para a CBS e corrija a regra de cálculo",
    },
    arredondamento_um_centavo: {
      titulo: "Diferença de arredondamento",
      orientacao: "Confira se o sistema arredonda por item ou pelo total",
    },
    total_nao_fecha: {
      titulo: "O total da nota não fecha com a soma dos itens",
      orientacao:
        "Peça ao responsável pelo sistema de emissão que some o imposto item por item e arredonde só no total",
    },
  };
