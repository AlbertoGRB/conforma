/** As quatro planilhas: colunas, descrição de cada uma e a conversão de uma linha do banco em CSV. */
import { linhaCsv, numero, type Celula } from "./csv.ts";
import {
  formatarCentavos,
  formatarChaveDeAcesso,
  formatarCnpjDoCsv,
  formatarDataDoCsv,
  formatarDataEHoraDoCsv,
  formatarNumero,
  mascararCpf,
} from "./formatar.ts";

export type Coluna = { nome: string; descricao: string };

export const COLUNAS_DE_CLIENTES: readonly Coluna[] = [
  { nome: "CNPJ", descricao: "CNPJ do cliente, com pontuação." },
  {
    nome: "Razão social",
    descricao: "Razão social. Se tinha CPF no nome (MEI), o CPF sai como ***.***.***-**.",
  },
  { nome: "Nome fantasia", descricao: "Nome fantasia, também sem CPF." },
  { nome: "Regime", descricao: "regular (lucro real ou presumido), simples ou mei." },
  { nome: "UF", descricao: "Estado do cliente." },
  { nome: "Município (IBGE)", descricao: "Código IBGE do município, 7 dígitos." },
  { nome: "Situação", descricao: "ativo, pausado ou arquivado." },
  { nome: "Cadastrado em", descricao: "Data do cadastro no Conforma." },
];

export const COLUNAS_DE_NOTAS: readonly Coluna[] = [
  {
    nome: "Chave de acesso",
    descricao: "44 dígitos em grupos de 4, para o Excel não cortar o número.",
  },
  { nome: "Modelo", descricao: "NF-e, NFC-e ou NFS-e." },
  { nome: "Número", descricao: "Número da nota." },
  { nome: "Série", descricao: "Série da nota, quando há." },
  { nome: "Emitida em", descricao: "Data de emissão, no horário de Brasília." },
  { nome: "CNPJ do emitente", descricao: "CNPJ de quem emitiu a nota." },
  { nome: "CNPJ do cliente", descricao: "CNPJ do cliente do escritório a quem a nota pertence." },
  { nome: "Valor total", descricao: "Valor total da nota, em reais, com vírgula decimal." },
  {
    nome: "Situação da nota",
    descricao: "lida, cancelada, fora da reforma ou recebida (ainda sem XML).",
  },
  {
    nome: "Resultado da análise",
    descricao: "conforme, com pendência, não apurado, fora da reforma ou sem análise.",
  },
  { nome: "Simulada", descricao: "sim, quando o resultado vem de simulação; não, quando é real." },
  { nome: "Pendências abertas", descricao: "Quantas pendências da nota ainda estão abertas." },
  { nome: "Versão do motor", descricao: "Versão do motor de cálculo que fez a análise." },
  { nome: "Versão da base", descricao: "Versão da base de regras usada na análise." },
];

export const COLUNAS_DE_PENDENCIAS: readonly Coluna[] = [
  { nome: "Chave da nota", descricao: "Chave de acesso da nota, em grupos de 4 dígitos." },
  { nome: "CNPJ do cliente", descricao: "CNPJ do cliente dono da nota." },
  { nome: "Causa", descricao: "Código da causa da pendência." },
  { nome: "Severidade", descricao: "bloqueia, corrigir ou revisar." },
  { nome: "Item", descricao: "Número do item da nota; 0 quando vale para a nota toda." },
  { nome: "Campo", descricao: "Campo da nota onde a diferença apareceu, quando há." },
  { nome: "Impacto (R$)", descricao: "Valor em jogo da pendência, em reais; vazio quando não há." },
  { nome: "Simulada", descricao: "sim ou não." },
  {
    nome: "Situação",
    descricao: "aberta, resolvida, ignorada ou obsoleta (a nota foi reanalisada).",
  },
  { nome: "Detectada em", descricao: "Data e hora em que a pendência apareceu." },
  { nome: "Baixada em", descricao: "Data e hora em que foi resolvida ou ignorada." },
];

export const COLUNAS_DE_AVISOS: readonly Coluna[] = [
  { nome: "CNPJ do cliente", descricao: "CNPJ do cliente que recebeu o aviso." },
  { nome: "Canal", descricao: "whatsapp ou email." },
  { nome: "Situação", descricao: "pedido, enfileirado ou falhou." },
  { nome: "Criado em", descricao: "Data e hora do pedido do aviso." },
  { nome: "Enfileirado em", descricao: "Data e hora em que o aviso entrou na fila de envio." },
];

const nomes = (colunas: readonly Coluna[]) => colunas.map((c) => c.nome);
export const CABECALHO_DE_CLIENTES = nomes(COLUNAS_DE_CLIENTES);
export const CABECALHO_DE_NOTAS = nomes(COLUNAS_DE_NOTAS);
export const CABECALHO_DE_PENDENCIAS = nomes(COLUNAS_DE_PENDENCIAS);
export const CABECALHO_DE_AVISOS = nomes(COLUNAS_DE_AVISOS);

const MODELOS: Record<string, string> = { nfe: "NF-e", nfce: "NFC-e", nfse: "NFS-e" };
const SITUACOES_DA_NOTA: Record<string, string> = {
  lida: "lida",
  cancelada: "cancelada",
  fora_da_reforma: "fora da reforma",
  recebida: "recebida",
};
const RESULTADOS: Record<string, string> = {
  conforme: "conforme",
  com_pendencia: "com pendência",
  nao_apurado: "não apurado",
  fora_da_reforma: "fora da reforma",
};
const SITUACOES_DA_PENDENCIA: Record<string, string> = {
  aberta: "aberta",
  corrigida: "resolvida",
  ignorada: "ignorada",
  obsoleta: "obsoleta",
};

const simOuNao = (valor: boolean | null): string | null =>
  valor === null ? null : valor ? "sim" : "não";
const traduzir = (tabela: Record<string, string>, valor: string): string => tabela[valor] ?? valor;
const inteiro = (valor: number | null): Celula => (valor === null ? null : numero(String(valor)));

export type ClienteExportado = {
  cnpj: string;
  razaoSocial: string;
  nomeFantasia: string | null;
  regime: string | null;
  uf: string | null;
  municipioIbge: string | null;
  situacao: string;
  criadoEm: string;
};

export function linhaDeCliente(c: ClienteExportado): string {
  return linhaCsv([
    formatarCnpjDoCsv(c.cnpj),
    mascararCpf(c.razaoSocial),
    c.nomeFantasia === null ? null : mascararCpf(c.nomeFantasia),
    c.regime,
    c.uf,
    c.municipioIbge,
    c.situacao,
    formatarDataDoCsv(c.criadoEm),
  ]);
}

export type NotaExportada = {
  chave: string;
  modelo: string;
  numero: string;
  serie: string | null;
  emitidaEm: string;
  cnpjEmitente: string | null;
  cnpjCliente: string;
  /** Decimal em texto, como o banco devolve ("1234.56"). */
  valorTotal: string;
  situacaoDaNota: string;
  /** Nulo quando a nota ainda não tem análise. */
  resultadoDaAnalise: string | null;
  simulada: boolean | null;
  pendenciasAbertas: number | null;
  versaoDoMotor: string | null;
  versaoDaBase: string | null;
};

export function linhaDeNota(n: NotaExportada): string {
  return linhaCsv([
    formatarChaveDeAcesso(n.chave),
    traduzir(MODELOS, n.modelo),
    n.numero,
    n.serie,
    formatarDataDoCsv(n.emitidaEm),
    n.cnpjEmitente === null ? null : formatarCnpjDoCsv(n.cnpjEmitente),
    formatarCnpjDoCsv(n.cnpjCliente),
    numero(formatarNumero(n.valorTotal)),
    traduzir(SITUACOES_DA_NOTA, n.situacaoDaNota),
    n.resultadoDaAnalise === null ? "sem análise" : traduzir(RESULTADOS, n.resultadoDaAnalise),
    simOuNao(n.simulada),
    inteiro(n.pendenciasAbertas),
    n.versaoDoMotor,
    n.versaoDaBase,
  ]);
}

export type PendenciaExportada = {
  chaveDaNota: string;
  cnpjCliente: string;
  causa: string;
  severidade: string;
  item: number;
  campo: string;
  impactoCentavos: number | bigint | string | null;
  simulada: boolean;
  situacao: string;
  detectadaEm: string;
  baixadaEm: string | null;
};

export function linhaDePendencia(p: PendenciaExportada): string {
  return linhaCsv([
    formatarChaveDeAcesso(p.chaveDaNota),
    formatarCnpjDoCsv(p.cnpjCliente),
    p.causa,
    p.severidade,
    numero(String(p.item)),
    p.campo === "" ? null : p.campo,
    p.impactoCentavos === null ? null : numero(formatarCentavos(p.impactoCentavos)),
    simOuNao(p.simulada),
    traduzir(SITUACOES_DA_PENDENCIA, p.situacao),
    formatarDataEHoraDoCsv(p.detectadaEm),
    p.baixadaEm === null ? null : formatarDataEHoraDoCsv(p.baixadaEm),
  ]);
}

export type AvisoExportado = {
  cnpjCliente: string;
  canal: string;
  situacao: string;
  criadoEm: string;
  enfileiradoEm: string | null;
};

/** O aviso sai sem assunto e sem texto: o que foi dito ao cliente final não faz parte da exportação. */
export function linhaDeAviso(a: AvisoExportado): string {
  return linhaCsv([
    formatarCnpjDoCsv(a.cnpjCliente),
    a.canal,
    a.situacao,
    formatarDataEHoraDoCsv(a.criadoEm),
    a.enfileiradoEm === null ? null : formatarDataEHoraDoCsv(a.enfileiradoEm),
  ]);
}
