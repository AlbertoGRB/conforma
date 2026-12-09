import { FIM_DE_LINHA, INICIO_DO_CSV } from "./csv.ts";
import { formatarDataEHoraDoCsv } from "./formatar.ts";
import {
  COLUNAS_DE_AVISOS,
  COLUNAS_DE_CLIENTES,
  COLUNAS_DE_NOTAS,
  COLUNAS_DE_PENDENCIAS,
  type Coluna,
} from "./planilhas.ts";

/** Muda quando uma coluna entra, sai ou troca de sentido. */
export const VERSAO_DA_EXPORTACAO = "1";

export type ArquivoDaExportacao = {
  nome: string;
  descricao: string;
  colunas: readonly Coluna[];
};

export const ARQUIVOS_DA_EXPORTACAO: readonly ArquivoDaExportacao[] = [
  {
    nome: "leia-me.txt",
    descricao: "Este arquivo: o que cada planilha traz, a data e a versão da exportação.",
    colunas: [],
  },
  {
    nome: "clientes.csv",
    descricao: "Os clientes do escritório, um por linha.",
    colunas: COLUNAS_DE_CLIENTES,
  },
  {
    nome: "notas.csv",
    descricao: "As notas lidas, com o resultado da análise e as versões usadas.",
    colunas: COLUNAS_DE_NOTAS,
  },
  {
    nome: "pendencias.csv",
    descricao: "As pendências apontadas nas notas, abertas, resolvidas ou ignoradas.",
    colunas: COLUNAS_DE_PENDENCIAS,
  },
  {
    nome: "avisos.csv",
    descricao: "Os avisos pedidos aos clientes, sem o texto da mensagem.",
    colunas: COLUNAS_DE_AVISOS,
  },
];

/** Texto do `leia-me.txt`. Quem monta o ZIP escreve com BOM e CRLF, como as planilhas. */
export function leiaMe(opcoes: { geradoEm: string }): string {
  const linhas: string[] = [
    "Exportação de dados do escritório (Conforma)",
    "",
    `Gerada em: ${formatarDataEHoraDoCsv(opcoes.geradoEm)} (horário de Brasília)`,
    `Versão do formato: ${VERSAO_DA_EXPORTACAO}`,
    "",
    "Como abrir: as planilhas são CSV em UTF-8, separadas por ponto e vírgula. No Excel em português,",
    "use Dados > De Texto/CSV, ou abra o arquivo direto. Número com vírgula decimal e sem separador",
    "de milhar (1234,56). Data em dd/MM/yyyy; com hora, dd/MM/yyyy HH:mm, no horário de Brasília.",
    "Texto que começaria com = + - @ aparece com um apóstrofo na frente, para o Excel não executar.",
    "",
    "O que não vem nesta exportação: CPF, nome ou endereço de destinatário pessoa física, XML das",
    "notas, texto das mensagens enviadas aos clientes e contatos (e-mail e telefone).",
    "O CPF que estiver no nome de um MEI aparece como ***.***.***-**.",
    "",
    "Esta exportação fica disponível para baixar por 7 dias.",
    "",
  ];
  for (const arquivo of ARQUIVOS_DA_EXPORTACAO) {
    linhas.push(`${arquivo.nome}`, `  ${arquivo.descricao}`);
    for (const coluna of arquivo.colunas) linhas.push(`  - ${coluna.nome}: ${coluna.descricao}`);
    linhas.push("");
  }
  return INICIO_DO_CSV + linhas.join(FIM_DE_LINHA);
}
