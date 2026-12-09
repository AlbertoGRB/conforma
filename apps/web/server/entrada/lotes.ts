import type { z } from "zod";
import { dependencias } from "../dependencias";
import { ErroDeRota } from "../erros";
import type { Contexto } from "../portas";
import { paginar } from "../respostas";
import {
  TAMANHO_MAXIMO_DO_LOTE,
  type Lote,
  type LoteCriado,
  type criarLoteEntrada,
  type listarLotesConsulta,
} from "@/shared/contratos/v1-entrada";
import { caminhoDoArquivo, recusarArquivo, tipoPeloNome } from "./arquivos";
import { dependenciasDaEntrada } from "./dependencias";
import type { LoteLinha } from "./portas";

const DEZ_MINUTOS_EM_MS = 10 * 60 * 1000;

const naoEncontrado = () => new ErroDeRota("NAO_ENCONTRADO", "Lote não encontrado.");

export function paraLote(l: LoteLinha, motivos: Lote["quarentenaPorMotivo"] = {}): Lote {
  return {
    id: l.id,
    origem: l.origem,
    situacao: l.situacao,
    recebidos: l.recebidos,
    lidas: l.lidas,
    duplicadas: l.duplicadas,
    quarentena: l.quarentena,
    quarentenaPorMotivo: motivos,
    clientesNovos: l.clientesNovos,
    recebidas: l.recebidas,
    erro: l.erro,
    criadoEm: l.criadoEm,
    concluidoEm: l.concluidoEm,
  };
}

/**
 * Abre o lote e devolve uma URL de upload por arquivo. O ZIP de 100 MB vai direto ao Storage, sem passar
 * pelo Next; depois `marcarLoteEnviado` põe o lote na fila.
 */
export async function criarLote(
  ctx: Contexto,
  entrada: z.output<typeof criarLoteEntrada>,
): Promise<LoteCriado> {
  const d = await dependencias();
  const e = await dependenciasDaEntrada();

  entrada.arquivos.forEach((arquivo, i) => {
    const tipo = tipoPeloNome(arquivo.nome);
    const combina =
      (tipo === "zip" && arquivo.tipo === "application/zip") ||
      (tipo === "xml" && arquivo.tipo !== "application/zip");
    if (!combina) throw recusarArquivo(`arquivos.${i}.nome`, "tipo_nao_aceito");
  });

  const lote = await e.entrada.abrirLote(ctx.escritorioId, ctx.usuarioId);
  const expiraEm = new Date(d.agora().getTime() + DEZ_MINUTOS_EM_MS).toISOString();
  const envios = await Promise.all(
    entrada.arquivos.map(async (arquivo, i) => ({
      nome: arquivo.nome,
      url: await e.armazenamento.urlDeEnvio(
        caminhoDoArquivo(ctx.escritorioId, lote.id, i, arquivo.nome),
      ),
      expiraEm,
    })),
  );
  return { lote: paraLote(lote), envios, tamanhoMaximo: TAMANHO_MAXIMO_DO_LOTE };
}

export async function listarLotes(ctx: Contexto, consulta: z.output<typeof listarLotesConsulta>) {
  const e = await dependenciasDaEntrada();
  const { itens, total } = await e.entrada.listarLotes(
    ctx.escritorioId,
    consulta.pagina,
    consulta.porPagina,
  );
  const motivos = await e.entrada.motivosDaQuarentena(
    ctx.escritorioId,
    itens.map((l) => l.id),
  );
  return {
    lotes: itens.map((l) => paraLote(l, motivos.get(l.id))),
    paginacao: paginar(total, consulta.pagina, consulta.porPagina),
  };
}

export async function obterLote(ctx: Contexto, id: string): Promise<Lote> {
  const e = await dependenciasDaEntrada();
  const linha = await e.entrada.obterLote(ctx.escritorioId, id);
  if (!linha) throw naoEncontrado();
  const motivos = await e.entrada.motivosDaQuarentena(ctx.escritorioId, [id]);
  return paraLote(linha, motivos.get(id));
}

/** Pode ser chamado de novo sem efeito: o banco só tira o lote de `aguardando_envio` uma vez. */
export async function marcarLoteEnviado(
  ctx: Contexto,
  id: string,
  idRequisicao: string,
): Promise<Lote> {
  const e = await dependenciasDaEntrada();
  const antes = await e.entrada.obterLote(ctx.escritorioId, id);
  if (!antes) throw naoEncontrado();
  if (antes.situacao === "aguardando_envio") {
    await e.servidor.enviarLote(id, ctx.escritorioId, idRequisicao);
  }
  return obterLote(ctx, id);
}
