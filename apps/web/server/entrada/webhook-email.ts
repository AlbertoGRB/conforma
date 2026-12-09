import { createHash } from "node:crypto";
import {
  CABECALHO_DESTINATARIO_EMAIL,
  ErroPermanenteDoEmail,
} from "@/adapters/caixa-entrada/porta";
import { CABECALHO_ASSINATURA_EMAIL, CABECALHO_CARIMBO_EMAIL } from "@/shared/contratos/v1-entrada";
import { podeEscrever } from "@conforma/dominio/plano";
import { dependencias } from "../dependencias";
import { ErroDeRota } from "../erros";
import { limitarTaxa } from "../limitar-taxa";
import { caminhoDoArquivo, tipoMime, tipoPeloNome } from "./arquivos";
import { dependenciasDaEntrada } from "./dependencias";

export type ResultadoDoEmail = { recebido: boolean };

const ignorado: ResultadoDoEmail = { recebido: false };

/**
 * Entrada pelo e-mail. Só a assinatura inválida recusa (403); todo erro permanente do e-mail
 * (ilegível, sem anexo, endereço que não existe, entrada desligada, repetido) responde 2xx para o
 * provedor não repetir a entrega.
 */
export async function receberEmailDeEntrada(
  req: Request,
  corpoBruto: Uint8Array,
  idRequisicao: string,
): Promise<ResultadoDoEmail> {
  const e = await dependenciasDaEntrada();

  // O corpo já foi lido pelo definirRota; a porta lê de uma requisição, então ela é refeita só com o que importa.
  const cabecalhos = new Headers();
  for (const nome of [
    CABECALHO_ASSINATURA_EMAIL,
    CABECALHO_CARIMBO_EMAIL,
    CABECALHO_DESTINATARIO_EMAIL,
  ]) {
    const valor = req.headers.get(nome);
    if (valor !== null) cabecalhos.set(nome, valor);
  }
  const refeita = new Request(req.url, {
    method: "POST",
    headers: cabecalhos,
    body: corpoBruto as unknown as BodyInit,
  });

  let email;
  try {
    email = await e.caixa.validar(refeita);
  } catch (erro) {
    if (erro instanceof ErroPermanenteDoEmail) return ignorado;
    throw erro;
  }
  if (!email) throw new ErroDeRota("SEM_PERMISSAO", "Assinatura inválida.");

  const apelido = email.para.split("@")[0] ?? "";
  const escritorio = apelido ? await e.servidor.escritorioPorApelido(apelido) : null;
  if (!escritorio?.emailLigado) return ignorado;
  // Conta suspensa ou cancelada não importa nada (spec 008). Vem antes de ler o anexo e do Storage.
  if (!podeEscrever(await (await dependencias()).conta.situacao(escritorio.escritorioId))) {
    return ignorado;
  }

  const anexos = email.anexos.flatMap((a) => {
    const tipo = tipoPeloNome(a.nome);
    return tipo && a.conteudo.byteLength > 0 ? [{ ...a, tipo }] : [];
  });
  if (anexos.length === 0) return ignorado;

  const idMensagemHash = createHash("sha256").update(email.idMensagem).digest("hex");
  if (await e.servidor.emailJaRecebido(escritorio.escritorioId, idMensagemHash)) return ignorado;

  // Por escritório e separado do upload da equipe: um e-mail em loop não enche a fila do dono.
  await limitarTaxa("lote_email", escritorio.escritorioId);

  const loteId = crypto.randomUUID();
  const caminhos = anexos.map((a, i) =>
    caminhoDoArquivo(escritorio.escritorioId, loteId, i, a.nome),
  );
  await Promise.all(
    anexos.map((a, i) => e.armazenamento.guardar(caminhos[i]!, a.conteudo, tipoMime(a.tipo))),
  );

  const entrou = await e.servidor.receberLote({
    loteId,
    escritorioId: escritorio.escritorioId,
    origem: "email",
    linkEnvioId: null,
    idRequisicao,
    idMensagemHash,
    remetenteMascarado: email.remetenteMascarado,
  });
  if (!entrou) {
    // Duas entregas do mesmo e-mail ao mesmo tempo: a outra venceu e esta apaga o que gravou.
    await e.armazenamento.remover(caminhos);
    return ignorado;
  }
  return { recebido: true };
}
