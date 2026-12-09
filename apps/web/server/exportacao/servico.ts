import {
  EXPORTACOES_NA_LISTA,
  type ArquivoDaExportacao,
  type Exportacao,
} from "@/shared/contratos/v1-exportacao";
import { dependencias } from "../dependencias";
import { ErroDeRota } from "../erros";
import type { Contexto } from "../portas";
import { dependenciasDaExportacao } from "./dependencias";
import { RecusaDaExportacao, type LinhaDaExportacao } from "./portas";

const SEGUNDOS_DA_URL = 300;

function situacaoInvalida(): ErroDeRota {
  return new ErroDeRota(
    "REGRA_DE_NEGOCIO",
    "Esta exportação não está disponível para baixar. Peça uma nova.",
    [{ campo: "exportacao", codigo: "SITUACAO_INVALIDA" }],
  );
}

function paraExportacao(l: LinhaDaExportacao, agora: Date): Exportacao {
  // Passou de 7 dias, mas a rotina ainda não apagou o arquivo: para a pessoa já expirou.
  const venceu = l.situacao === "pronta" && l.expiraEm !== null && new Date(l.expiraEm) <= agora;
  const situacao = venceu ? "expirada" : l.situacao;
  return {
    id: l.id,
    situacao,
    tamanhoBytes: l.tamanhoBytes,
    criadoEm: l.criadoEm,
    prontaEm: l.prontaEm,
    venceEm: situacao === "pronta" ? l.expiraEm : null,
    motivoFalha: situacao === "falhou" ? l.motivoFalha : null,
  };
}

async function detalheOuErro(id: string): Promise<Exportacao> {
  const d = await dependencias();
  const linha = await (await dependenciasDaExportacao()).repositorio.detalhe(id);
  if (!linha) throw new ErroDeRota("NAO_ENCONTRADO", "Exportação não encontrada.");
  return paraExportacao(linha, d.agora());
}

/** Cria o pedido e enfileira (tudo na mesma função do banco). Já havendo um em andamento, devolve o dele. */
export async function pedirExportacao(
  ctx: Contexto,
): Promise<{ exportacao: Exportacao; criada: boolean }> {
  const e = await dependenciasDaExportacao();
  const pedido = await e.repositorio.pedir(ctx.escritorioId);
  if (!pedido)
    throw new ErroDeRota("SEM_PERMISSAO", "Só o dono do escritório pode exportar os dados.");
  return { exportacao: await detalheOuErro(pedido.id), criada: pedido.criado };
}

export async function listarExportacoes(): Promise<Exportacao[]> {
  const d = await dependencias();
  const linhas = await (await dependenciasDaExportacao()).repositorio.listar(EXPORTACOES_NA_LISTA);
  const agora = d.agora();
  return linhas.map((l) => paraExportacao(l, agora));
}

/** A trilha vem antes da URL: `caminho_da_exportacao` grava `exportacao.baixada` e só então se assina. */
export async function arquivoDaExportacao(id: string): Promise<ArquivoDaExportacao> {
  const e = await dependenciasDaExportacao();
  const atual = await detalheOuErro(id);
  if (atual.situacao !== "pronta") throw situacaoInvalida();
  let caminho: string | null;
  try {
    caminho = await e.repositorio.caminhoParaBaixar(id);
  } catch (erro) {
    if (erro instanceof RecusaDaExportacao) throw situacaoInvalida();
    throw erro;
  }
  if (!caminho) throw new ErroDeRota("NAO_ENCONTRADO", "Exportação não encontrada.");
  const url = await e.armazenamento.urlAssinada(caminho, SEGUNDOS_DA_URL);
  const agora = (await dependencias()).agora();
  return {
    url,
    expiraEm: new Date(agora.getTime() + SEGUNDOS_DA_URL * 1000).toISOString(),
    nomeDoArquivo: `exportacao-conforma-${atual.prontaEm?.slice(0, 10) ?? "dados"}.zip`,
  };
}
