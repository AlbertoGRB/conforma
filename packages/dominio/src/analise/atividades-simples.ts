/**
 * Atividades do Simples Nacional (`cAtivSN`), do catálogo oficial do motor do Simples Nacional,
 * versão do motor 1.0.2 (commit f90b652), código-fonte MIT da Receita.
 * Fonte: flyway/sql/manutencao/V0049__catalogo_oficial_atividades_simples_nacional.sql
 * (tabela ATIVIDADE_SIMPLES_NACIONAL, NT 2026.005). A V0068 só corrige os anexos do Fator R da
 * atividade 09, que não entram aqui; a V0071 só liga indicadores de ISS. Nenhuma linha muda de nome.
 * As atividades 12 e 13 têm a mesma descrição oficial e se distinguem pelo anexo, então o nome
 * leva o anexo. O travessão da atividade 09 saiu do texto.
 */
export type AtividadeDoSimples = { cAtivSN: string; nome: string };

export const ATIVIDADES_SIMPLES: readonly AtividadeDoSimples[] = [
  {
    cAtivSN: "01",
    nome: "Revenda de mercadorias, venda de mercadorias industrializadas pelo contribuinte",
  },
  { cAtivSN: "02", nome: "Operações com os demais bens materiais, sem incidência de ICMS" },
  {
    cAtivSN: "03",
    nome: "Venda de mercadorias industrializadas pelo contribuinte, com industrialização incentivada na Zona Franca de Manaus",
  },
  {
    cAtivSN: "04",
    nome: "Operações com os demais bens materiais, com industrialização incentivada na Zona Franca de Manaus, sem incidência de ICMS",
  },
  {
    cAtivSN: "05",
    nome: "Prestação de serviços de transporte intermunicipal e interestadual de carga ou de passageiros autorizados no inciso VI do art. 17 da LC 123",
  },
  { cAtivSN: "06", nome: "Prestação de serviços de comunicação" },
  {
    cAtivSN: "07",
    nome: "Prestação de serviços, cessão de direitos, de uso ou de espaço com incidência do ISS, tributados exclusivamente pelo Anexo III",
  },
  {
    cAtivSN: "08",
    nome: "Prestação de serviços contábeis autorizados a pagar o ISS em valor fixo em guia do Município",
  },
  { cAtivSN: "09", nome: 'Prestação de serviços sujeitos ao Fator "R"' },
  {
    cAtivSN: "10",
    nome: "Prestação de serviços de transporte municipal rodoviário, metroviário, ferroviário e aquaviário de passageiros relacionados no subitem 16.01 da lista anexa à LC 116/2003",
  },
  {
    cAtivSN: "11",
    nome: "Locação de bens móveis e operações com serviços, bens imateriais e direitos, inclusive com bens imóveis, sem incidência de ISS",
  },
  {
    cAtivSN: "12",
    nome: "Prestação de serviços da área da construção civil relacionados nos subitens 7.02 e 7.05 da lista anexa à LC 116/2003 (Anexo III)",
  },
  {
    cAtivSN: "13",
    nome: "Prestação de serviços da área da construção civil relacionados nos subitens 7.02 e 7.05 da lista anexa à LC 116/2003 (Anexo IV)",
  },
  { cAtivSN: "14", nome: "Prestação de serviços" },
  { cAtivSN: "90", nome: "Operações não tributáveis" },
];
