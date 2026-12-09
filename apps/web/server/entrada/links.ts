import type { z } from "zod";
import { dependencias } from "../dependencias";
import { ErroDeBanco, ErroDeRota } from "../erros";
import type { Contexto } from "../portas";
import { hashDoToken } from "../token";
import {
  ROTAS_V1_ENTRADA,
  type LinkEnvio,
  type LinkEnvioCriado,
  type XmlDaNota,
  type criarLinkEnvioEntrada,
} from "@/shared/contratos/v1-entrada";
import { dependenciasDaEntrada } from "./dependencias";
import type { LinkLinha } from "./portas";

const UM_DIA_EM_MS = 24 * 3600 * 1000;
const SEGUNDOS_DA_URL_DO_XML = 60;

function paraLink(l: LinkLinha, agora: Date): LinkEnvio {
  const situacao = l.revogadoEm ? "revogado" : new Date(l.expiraEm) <= agora ? "vencido" : "ativo";
  return { id: l.id, clienteId: l.clienteId, situacao, expiraEm: l.expiraEm, criadoEm: l.criadoEm };
}

async function exigirCliente(ctx: Contexto, clienteId: string): Promise<void> {
  const d = await dependencias();
  if (!(await d.clientes.obter(ctx.escritorioId, clienteId))) {
    throw new ErroDeRota("NAO_ENCONTRADO", "Cliente não encontrado.");
  }
}

export async function listarLinks(ctx: Contexto, clienteId: string): Promise<LinkEnvio[]> {
  const d = await dependencias();
  const e = await dependenciasDaEntrada();
  await exigirCliente(ctx, clienteId);
  const links = await e.entrada.linksDoCliente(ctx.escritorioId, clienteId);
  return links.map((l) => paraLink(l, d.agora()));
}

/** O token aparece só aqui, na resposta; o banco guarda o hash. */
export async function criarLink(
  ctx: Contexto,
  clienteId: string,
  entrada: z.output<typeof criarLinkEnvioEntrada>,
): Promise<LinkEnvioCriado> {
  const d = await dependencias();
  const e = await dependenciasDaEntrada();
  await exigirCliente(ctx, clienteId);
  const token = d.novoToken();
  const link = await e.entrada.criarLink({
    escritorioId: ctx.escritorioId,
    clienteId,
    tokenHash: hashDoToken(token),
    expiraEm: new Date(d.agora().getTime() + entrada.validadeDias * UM_DIA_EM_MS),
    criadoPor: ctx.usuarioId,
  });
  return {
    link: paraLink(link, d.agora()),
    url: new URL(ROTAS_V1_ENTRADA.paginaDeEnvio(token), d.urlPublica()).toString(),
  };
}

export async function revogarLink(ctx: Contexto, id: string): Promise<void> {
  const d = await dependencias();
  const e = await dependenciasDaEntrada();
  if (!(await e.entrada.revogarLink(ctx.escritorioId, id, d.agora()))) {
    throw new ErroDeRota("NAO_ENCONTRADO", "Link não encontrado.");
  }
}

/** A trilha registra a pessoa dentro do banco antes de a URL ser assinada; o XML sai por 60 s. */
export async function urlDoXml(notaId: string): Promise<XmlDaNota> {
  const d = await dependencias();
  const e = await dependenciasDaEntrada();
  let caminho: string | null;
  try {
    caminho = await e.entrada.caminhoDoXml(notaId);
  } catch (erro) {
    if (erro instanceof ErroDeBanco && erro.tipo === "regra") {
      throw new ErroDeRota("REGRA_DE_NEGOCIO", "O XML desta nota já foi apagado pela retenção.", [
        { campo: "xml", codigo: "XML_APAGADO" },
      ]);
    }
    throw erro;
  }
  if (!caminho) throw new ErroDeRota("NAO_ENCONTRADO", "Nota não encontrada.");
  return {
    url: await e.armazenamento.urlDoXml(caminho, SEGUNDOS_DA_URL_DO_XML),
    expiraEm: new Date(d.agora().getTime() + SEGUNDOS_DA_URL_DO_XML * 1000).toISOString(),
  };
}
