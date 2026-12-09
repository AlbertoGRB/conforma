import { mascararChave } from "@conforma/dominio/nota";
import type { z } from "zod";
import { dependencias } from "../dependencias";
import { ErroDeBanco, ErroDeRota } from "../erros";
import type { Contexto } from "../portas";
import { paginar } from "../respostas";
import {
  MOTIVOS_LIBERAVEIS,
  type ItemQuarentena,
  type ResultadoDaLiberacao,
  type listarQuarentenaConsulta,
} from "@/shared/contratos/v1-entrada";
import { caminhoDoArquivo } from "./arquivos";
import { dependenciasDaEntrada } from "./dependencias";
import type { QuarentenaLinha } from "./portas";

const naoEncontrado = () =>
  new ErroDeRota("NAO_ENCONTRADO", "Arquivo da quarentena não encontrado.");

const paraItem = (l: QuarentenaLinha): ItemQuarentena => ({
  id: l.id,
  loteId: l.loteId,
  origem: l.origem,
  motivo: l.motivo,
  nomeArquivo: l.nomeArquivo,
  chaveMascarada: l.chave ? mascararChave(l.chave) : null,
  cnpjEmitente: l.cnpjEmitente,
  recebidoEm: l.recebidoEm,
});

export async function listarQuarentena(
  ctx: Contexto,
  consulta: z.output<typeof listarQuarentenaConsulta>,
) {
  const e = await dependenciasDaEntrada();
  const { itens, total } = await e.entrada.listarQuarentena(ctx.escritorioId, consulta);
  return {
    itens: itens.map(paraItem),
    paginacao: paginar(total, consulta.pagina, consulta.porPagina),
  };
}

async function exigirAberto(ctx: Contexto, id: string): Promise<QuarentenaLinha> {
  const e = await dependenciasDaEntrada();
  const item = await e.entrada.obterQuarentena(ctx.escritorioId, id);
  if (!item) throw naoEncontrado();
  if (item.resolvidoEm) {
    throw new ErroDeRota("REGRA_DE_NEGOCIO", "Este arquivo já foi resolvido.", [
      { campo: "id", codigo: "JA_RESOLVIDO" },
    ]);
  }
  return item;
}

/**
 * Libera o arquivo: copia para a pasta de um lote novo e põe esse lote na fila, marcado como liberado.
 * Quem lê o XML e cadastra o cliente é o worker, então a nota ainda não existe quando a rota responde.
 */
export async function liberarQuarentena(ctx: Contexto, id: string): Promise<ResultadoDaLiberacao> {
  const e = await dependenciasDaEntrada();
  const item = await exigirAberto(ctx, id);
  if (!(MOTIVOS_LIBERAVEIS as readonly string[]).includes(item.motivo)) {
    throw new ErroDeRota("REGRA_DE_NEGOCIO", "Este motivo só pode ser descartado.", [
      { campo: "motivo", codigo: "MOTIVO_NAO_LIBERAVEL" },
    ]);
  }

  const novoLoteId = crypto.randomUUID();
  const destino = caminhoDoArquivo(ctx.escritorioId, novoLoteId, 0, item.nomeArquivo);
  await e.armazenamento.copiar(item.caminho, destino);
  try {
    const criado = await e.entrada.liberarQuarentena(id, novoLoteId, crypto.randomUUID());
    if (!criado) throw naoEncontrado();
  } catch (erro) {
    await e.armazenamento.remover([destino]).catch(() => {});
    if (erro instanceof ErroDeBanco) {
      throw new ErroDeRota("REGRA_DE_NEGOCIO", "Este arquivo já foi resolvido.");
    }
    throw erro;
  }
  return { notaId: null, clienteCriado: false };
}

export async function descartarQuarentena(ctx: Contexto, id: string): Promise<void> {
  const d = await dependencias();
  const e = await dependenciasDaEntrada();
  const item = await exigirAberto(ctx, id);
  const descartou = await e.entrada.descartarQuarentena(
    ctx.escritorioId,
    id,
    ctx.usuarioId,
    d.agora(),
  );
  if (!descartou) throw naoEncontrado();
  // O arquivo não serve mais: sai do Storage junto. Se a remoção falhar, a retenção apaga depois.
  await e.armazenamento.remover([item.caminho]).catch(() => {});
}
