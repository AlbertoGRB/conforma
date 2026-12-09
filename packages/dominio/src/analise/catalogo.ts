/**
 * Catálogo estático da spec 004. Os textos de título e orientação não têm algarismo: a guarda de
 * saída da IA (017) recusa qualquer número, e a 006 monta o aviso com estes textos.
 * Trocar texto, severidade ou regra muda `VERSAO_REGRAS`.
 */
import type {
  CodigoDePendencia,
  ItemDoCatalogoDeMotivos,
  ItemDoCatalogoDePendencias,
  MotivoNaoApurado,
} from "./tipos.ts";

export const CATALOGO: Record<CodigoDePendencia, ItemDoCatalogoDePendencias> = {
  xml_fora_do_leiaute: {
    titulo: "XML fora do leiaute",
    severidade: "bloqueia",
    oQueEstaErrado: "O arquivo não segue o leiaute oficial. Mostra a posição que o motor apontou.",
    impacto:
      "A nota fora do leiaute é recusada na autorização; se já foi autorizada, o XML que chegou está diferente do original.",
    orientacao:
      "Peça o XML original, direto do emissor, e envie de novo. Se veio de um ERP, confira se o sistema mexeu no arquivo depois da emissão.",
    campos: [],
  },
  grupo_ibscbs_ausente: {
    titulo: "Grupo IBS/CBS ausente",
    severidade: "corrigir",
    oQueEstaErrado: "O item (ou o total da nota) não traz o grupo do IBS e da CBS.",
    impacto: "O imposto da operação não aparece na nota e pode ser cobrado depois.",
    orientacao:
      "Confira no ERP se o item tem a classificação do IBS e da CBS cadastrada e emita a nota de novo com o grupo preenchido.",
    campos: ["IBSCBS", "IBSCBSTot"],
  },
  classificacao_incompativel: {
    titulo: "Classificação incompatível ou ausente",
    severidade: "bloqueia",
    oQueEstaErrado:
      "A classificação (CST e cClassTrib) não é aceita para o NCM ou o NBS do item. Mostra a combinação e, na NFS-e, as admitidas.",
    impacto: "O motor recusa a combinação e a nota pode ser rejeitada.",
    orientacao:
      "Corrija o cadastro do produto ou do serviço com uma classificação admitida e emita de novo.",
    campos: ["ncm", "nbs", "cst", "cClassTrib"],
  },
  indicador_incompativel: {
    titulo: "Indicador de operação incompatível com o serviço",
    severidade: "bloqueia",
    oQueEstaErrado: "O indicador de operação não serve para o NBS do serviço. Mostra os válidos.",
    impacto: "O local de incidência e o imposto podem sair errados.",
    orientacao:
      "Troque o indicador de operação no cadastro do serviço; se o serviço mudou de natureza, confira o NBS.",
    campos: ["cIndOp", "nbs"],
  },
  local_incidencia_diferente: {
    titulo: "Local de incidência do IBS diferente",
    severidade: "corrigir",
    oQueEstaErrado:
      "O IBS foi declarado para um município, mas o indicador de operação manda usar outro.",
    impacto: "O IBS vai para o município errado.",
    orientacao:
      "Confira o endereço do tomador (ou o local da prestação) e o indicador de operação, e emita de novo com o município certo.",
    campos: ["cIndOp", "cLocIncid"],
  },
  base_diferente: {
    titulo: "Base de cálculo diferente",
    severidade: "corrigir",
    oQueEstaErrado: "A base declarada é diferente da calculada pelo motor.",
    impacto: "Todo o IBS e a CBS do item saem sobre a base errada.",
    orientacao:
      "Confira no ERP o que entra na base (frete, seguro, outras despesas, desconto, ICMS, PIS e COFINS) e corrija a regra de montagem.",
    campos: ["vBC"],
  },
  desconto_fora_da_base: {
    titulo: "Desconto fora da base",
    severidade: "corrigir",
    oQueEstaErrado: "O desconto do item não foi abatido da base.",
    impacto: "IBS e CBS calculados sobre um valor maior que o devido.",
    orientacao:
      "Peça ao cliente para configurar o ERP a abater o desconto da base do IBS e da CBS.",
    campos: ["vBC"],
  },
  ibs_esfera_errada: {
    titulo: "IBS na esfera errada (estado × município)",
    severidade: "corrigir",
    oQueEstaErrado: "As alíquotas do estado e do município estão trocadas em relação ao motor.",
    impacto: "O IBS é repartido entre estado e município de forma invertida.",
    orientacao:
      "Confira o município de incidência e a UF do estabelecimento no cadastro; o ERP está invertendo as parcelas.",
    campos: ["pIBSUF", "pIBSMun"],
  },
  ibs_diferente: {
    titulo: "IBS diferente",
    severidade: "corrigir",
    oQueEstaErrado: "A alíquota ou o valor do IBS é diferente do calculado.",
    impacto: "IBS a menos ou a mais na nota.",
    orientacao:
      "Confira a alíquota e a classificação do item no cadastro do ERP e corrija a regra de cálculo.",
    campos: ["pIBSUF", "pIBSMun", "vIBSUF", "vIBSMun", "vIBS"],
  },
  cbs_diferente: {
    titulo: "CBS diferente",
    severidade: "corrigir",
    oQueEstaErrado: "A alíquota ou o valor da CBS é diferente do calculado.",
    impacto: "CBS a menos ou a mais na nota.",
    orientacao:
      "Confira a alíquota e a classificação do item no cadastro do ERP e corrija a regra de cálculo.",
    campos: ["pCBS", "vCBS"],
  },
  arredondamento_um_centavo: {
    titulo: "Arredondamento de um centavo",
    severidade: "revisar",
    oQueEstaErrado: "O valor difere em um centavo do calculado.",
    impacto: "Pequeno, mas pode aparecer como diferença de total.",
    orientacao:
      'Veja se o ERP arredonda por item ou pelo total. Se o cliente só tem diferenças de um centavo, a decisão é do escritório: ignore a causa com o motivo "risco aceito".',
    campos: ["vIBSUF", "vIBSMun", "vIBS", "vCBS"],
  },
  total_nao_fecha: {
    titulo: "Total não fecha",
    severidade: "corrigir",
    oQueEstaErrado:
      'O total declarado (base, CBS ou IBS) difere da soma dos itens. Para a CBS: "Total de CBS difere da soma dos itens".',
    impacto: "Esta diferença pode causar rejeição de total.",
    orientacao:
      "O ERP soma o total de um jeito diferente da soma dos itens; confira o arredondamento e peça a correção.",
    campos: ["vBC", "vCBS", "vIBS"],
  },
};

/** O que cada motivo de "não apurado" quer dizer e o que o contador faz (spec 004, "Resultado da nota"). */
export const CATALOGO_DE_MOTIVOS: Record<MotivoNaoApurado, ItemDoCatalogoDeMotivos> = {
  leitor_desatualizado: {
    titulo: "Nota lida por uma versão antiga do leitor",
    oQueFazer: "Reenvie o XML para a nota ser lida de novo.",
  },
  nota_de_homologacao: {
    titulo: "Nota de homologação",
    oQueFazer: "Nada a fazer: é uma nota de teste.",
  },
  tributacao_nao_coberta: {
    titulo: "Tributação ainda não conferida",
    oQueFazer: "Confira à mão. A lista de grupos que ficaram de fora aparece na nota.",
  },
  nfse_prestador_do_simples: {
    titulo: "NFS-e de prestador do Simples",
    oQueFazer: "Confira à mão: o motor do Simples só cobre NF-e e NFC-e.",
  },
  mei_fora_do_escopo: { titulo: "Emitente MEI", oQueFazer: "Confira à mão." },
  regime_ausente: { titulo: "Regime do emitente ausente", oQueFazer: "Confira à mão." },
  simples_nao_calculado: {
    titulo: "Simples não calculado",
    oQueFazer: "Informe a atividade do cliente no cadastro do Simples, quando for o caso.",
  },
  aliquota_simples_ausente: {
    titulo: "Alíquota do Simples ausente",
    oQueFazer: "Informe a alíquota efetiva da competência no cadastro do Simples.",
  },
  local_de_incidencia_nao_lido: {
    titulo: "Local de incidência não lido",
    oQueFazer: "Confira à mão.",
  },
  base_nao_calculada: { titulo: "Base de cálculo não calculada", oQueFazer: "Confira à mão." },
  dado_ausente_na_nota: { titulo: "Dado ausente na nota", oQueFazer: "Confira à mão." },
  consulta_do_motor_falhou: {
    titulo: "Consulta ao motor falhou",
    oQueFazer: "Confira de novo mais tarde, com a reanálise.",
  },
  erro_do_motor: {
    titulo: "Resposta do motor ainda não mapeada",
    oQueFazer: "Confira à mão. O Conforma avisa o responsável pelo produto.",
  },
  contrato_do_motor: {
    titulo: "Resposta do motor fora do contrato",
    oQueFazer:
      "Confira de novo mais tarde, com a reanálise. O Conforma avisa o responsável pelo produto.",
  },
  entrada_recusada_pelo_motor: {
    titulo: "Entrada recusada pelo motor",
    oQueFazer:
      "Confira de novo mais tarde, com a reanálise. O defeito é do Conforma, que avisa o responsável pelo produto.",
  },
};
