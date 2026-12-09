import { podeEscrever } from "@conforma/dominio/plano";
import { dependencias } from "../dependencias";
import { ErroDeRota } from "../erros";
import { limitarTaxa } from "../limitar-taxa";
import { hashDoToken } from "../token";
import {
  ARQUIVOS_POR_LOTE,
  enviarPeloLinkCampos,
  tokenDoLink,
  type EnvioRecebido,
  type PaginaDeEnvio,
} from "@/shared/contratos/v1-entrada";
import { caminhoDoArquivo, recusarArquivo, tipoMime, tipoPeloNome } from "./arquivos";
import { dependenciasDaEntrada } from "./dependencias";
import type { LinkPublico } from "./portas";

/** Vencido, revogado, inexistente ou com formato errado: a resposta é uma só, para não revelar quais links existem. */
const indisponivel = () => new ErroDeRota("NAO_ENCONTRADO", "Link indisponível.");

async function linkDisponivel(token: string): Promise<LinkPublico> {
  const d = await dependencias();
  const e = await dependenciasDaEntrada();
  if (!tokenDoLink.safeParse(token).success) throw indisponivel();
  const link = await e.servidor.linkPorHash(hashDoToken(token));
  if (!link || link.revogadoEm || new Date(link.expiraEm) <= d.agora()) throw indisponivel();
  // Conta suspensa ou cancelada não importa nada (spec 008): a resposta é a mesma do link inexistente.
  if (!podeEscrever(await d.conta.situacao(link.escritorioId))) throw indisponivel();
  return link;
}

export async function paginaDeEnvio(token: string): Promise<PaginaDeEnvio> {
  const e = await dependenciasDaEntrada();
  const link = await linkDisponivel(token);
  return {
    escritorio: {
      nome: link.escritorioNome,
      logoUrl: link.logoCaminho ? await e.armazenamento.urlDoLogo(link.logoCaminho) : null,
    },
    validoAte: link.expiraEm,
  };
}

/**
 * O Turnstile é conferido pela `definirRota`, antes de ler o corpo e de olhar o token: sem isso, a
 * diferença entre "token inexistente" e "Turnstile inválido" diria a quem não resolveu o desafio
 * quais links existem.
 */
export async function receberEnvioPeloLink(
  token: string,
  formulario: FormData,
  idRequisicao: string,
): Promise<EnvioRecebido> {
  const e = await dependenciasDaEntrada();

  const texto = Object.fromEntries(
    [...formulario.entries()].filter((par): par is [string, string] => typeof par[1] === "string"),
  );
  if (!enviarPeloLinkCampos.safeParse(texto).success) {
    throw new ErroDeRota("VALIDACAO", "O envio só aceita arquivos.", [
      { campo: "corpo", codigo: "unrecognized_keys" },
    ]);
  }

  const link = await linkDisponivel(token);

  const brutos = formulario.getAll("arquivos");
  const arquivos = brutos.filter((a): a is File => typeof a !== "string");
  if (
    arquivos.length === 0 ||
    arquivos.length !== brutos.length ||
    arquivos.length > ARQUIVOS_POR_LOTE
  ) {
    throw new ErroDeRota("VALIDACAO", "Envie de 1 a 500 arquivos .xml ou .zip.", [
      { campo: "arquivos", codigo: "invalido" },
    ]);
  }
  const tipos = arquivos.map((arquivo, i) => {
    const tipo = tipoPeloNome(arquivo.name);
    if (!tipo || arquivo.size === 0) throw recusarArquivo(`arquivos.${i}`, "tipo_nao_aceito");
    return tipo;
  });

  // Um arquivo gasta uma unidade do limite diário do link, antes de gravar qualquer coisa.
  for (let i = 0; i < arquivos.length; i++) await limitarTaxa("envio_link", link.id);

  const loteId = crypto.randomUUID();
  const caminhos = arquivos.map((a, i) => caminhoDoArquivo(link.escritorioId, loteId, i, a.name));
  await Promise.all(
    arquivos.map(async (arquivo, i) =>
      e.armazenamento.guardar(
        caminhos[i]!,
        new Uint8Array(await arquivo.arrayBuffer()),
        tipoMime(tipos[i]!),
      ),
    ),
  );
  await e.servidor.receberLote({
    loteId,
    escritorioId: link.escritorioId,
    origem: "link",
    linkEnvioId: link.id,
    idRequisicao,
  });
  return { recebidos: arquivos.length };
}
