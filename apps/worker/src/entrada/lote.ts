import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { conferirAssinatura, lerNota, VERSAO_LEITOR } from "@conforma/dominio/nota";
import type { NotaLida } from "@conforma/dominio/nota";
import { ErroTemporario, type Registrador } from "../fila.ts";
import type {
  ArmazenamentoDoWorker,
  AssinaturaDaNota,
  LoteParaLer,
  RepositorioDeEntrada,
  ResumoDoLote,
} from "./portas.ts";
import type { MotivoQuarentena } from "../../../web/shared/contratos/v1-entrada.ts";
import {
  ErroDoLote,
  LIMITES_DO_ZIP,
  novoOrcamento,
  percorrerZip,
  type ArquivoDoZip,
} from "./zip.ts";

export type DependenciasDoLote = {
  repo: RepositorioDeEntrada;
  armazenamento: ArmazenamentoDoWorker;
  log: Registrador;
  agora: () => Date;
  /** Tempo máximo para ler o lote (spec 003: 5 min). */
  prazoEmMs?: number;
  /** Prazo da conferência de assinaturas que roda depois do resumo. */
  prazoDasAssinaturasEmMs?: number;
  /** Quantos XMLs são gravados ao mesmo tempo. */
  paralelismo?: number;
  /** Quanto XML assinado fica na memória até a conferência; o resto é relido do Storage. */
  memoriaDasAssinaturasEmBytes?: number;
};

const CINCO_MINUTOS = 5 * 60 * 1000;
const INICIO_DA_REFORMA = "2026";
const NOME_DO_MARCADOR = "nao-guardado";

const nomeBase = (caminho: string) => caminho.split("/").pop() ?? "";
const nomeDoArquivoEnviado = (caminho: string) => nomeBase(caminho).replace(/^\d{4}-/, "");
const nomeSeguro = (nome: string) =>
  nome
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9._-]+/g, "_")
    .slice(-80) || "arquivo";

const resumoVazio = (): ResumoDoLote => ({
  recebidos: 0,
  lidas: 0,
  duplicadas: 0,
  quarentena: 0,
  clientesNovos: 0,
  recebidas: 0,
});

type PendenteDeAssinatura = { notaId: string; bytes: Uint8Array | null; caminho: string };

/** Cabe no conferirAssinatura: só XML que carrega um elemento Signature gasta a conferência. */
const temAssinatura = (bytes: Uint8Array) => Buffer.from(bytes).includes("Signature");

/**
 * Lê um lote: baixa, abre, roteia cada XML pelo CNPJ, grava a nota e fecha o resumo. A assinatura de
 * quem veio por upload é conferida depois do resumo, para o resumo de 5.000 notas não esperar 12 ms
 * por nota. O erro de um arquivo vai para a quarentena; o erro do lote (ZIP bomba, tempo) falha o lote.
 */
export async function processarLote(
  deps: DependenciasDoLote,
  mensagem: { loteId: string; idRequisicao: string },
): Promise<void> {
  const { repo, log } = deps;
  const lote = await repo.lote(mensagem.loteId);
  if (!lote) {
    log("lote_inexistente", {});
    return;
  }
  if (lote.situacao !== "na_fila" && lote.situacao !== "lendo") {
    log("lote_ignorado", { situacao: lote.situacao });
    return;
  }

  await repo.iniciar(lote.id);
  await repo.limparQuarentenaAberta(lote.id);
  const inicio = deps.agora().getTime();
  const prazo = deps.prazoEmMs ?? CINCO_MINUTOS;
  const conferirPrazo = () => {
    if (deps.agora().getTime() - inicio > prazo) throw new ErroDoLote("tempo_esgotado");
  };

  const resumo = resumoVazio();
  const pendentes: PendenteDeAssinatura[] = [];
  const referenciados = new Set<string>();
  const pasta = await mkdtemp(join(tmpdir(), "conforma-lote-"));
  let motivoDaFalha: string | null = null;

  try {
    const leitor = criarLeitor({
      deps,
      lote,
      resumo,
      pendentes,
      referenciados,
      idRequisicao: mensagem.idRequisicao,
    });
    try {
      await leitor.ler(pasta, conferirPrazo);
    } catch (erro) {
      if (erro instanceof ErroDoLote) motivoDaFalha = erro.codigo;
      else if (erro instanceof ErroTemporario) throw erro;
      else {
        motivoDaFalha = "erro_interno";
        log("lote_com_erro", { tipoDoErro: erro instanceof Error ? erro.name : typeof erro });
      }
    }
  } finally {
    await rm(pasta, { recursive: true, force: true }).catch(() => {});
  }

  if (motivoDaFalha) {
    await repo.falhar(lote.id, motivoDaFalha, resumo, deps.agora());
    log("lote_falhou", { motivo: motivoDaFalha, recebidos: resumo.recebidos });
  } else {
    await repo.concluir(lote.id, resumo, deps.agora());
    log("lote_concluido", { ...resumo });
  }
  await limparOsArquivos(deps, lote, referenciados);
  if (pendentes.length > 0) await registrarAssinaturas(deps, lote.escritorioId, pendentes);
}

type ContextoDoLeitor = {
  deps: DependenciasDoLote;
  lote: LoteParaLer;
  resumo: ResumoDoLote;
  pendentes: PendenteDeAssinatura[];
  referenciados: Set<string>;
  idRequisicao: string;
};

function criarLeitor(c: ContextoDoLeitor) {
  const { deps, lote, resumo } = c;
  const { repo, armazenamento, log } = deps;
  const origemDeRoteamento = lote.origem === "upload" || lote.liberado;
  const chavesDoLote = new Set<string>();
  const cadastrando = new Map<string, Promise<string>>();
  let carteira = new Map<string, string>();
  let clienteDoLink: string | null = null;
  let sequenciaDoXml = 0;
  let sequenciaDaQuarentena = 0;
  let memoriaUsada = 0;
  const limiteDeMemoria = deps.memoriaDasAssinaturasEmBytes ?? 64 * 1024 * 1024;

  const emVoo = new Set<Promise<void>>();
  let falhaDaTarefa: unknown = null;
  const paralelismo = deps.paralelismo ?? 8;
  async function agendar(tarefa: () => Promise<void>): Promise<void> {
    if (falhaDaTarefa) throw falhaDaTarefa;
    while (emVoo.size >= paralelismo) await Promise.race(emVoo);
    const promessa: Promise<void> = tarefa()
      .catch((erro) => {
        falhaDaTarefa ??= erro;
      })
      .finally(() => emVoo.delete(promessa));
    emVoo.add(promessa);
  }
  async function esperarTudo(): Promise<void> {
    await Promise.all(emVoo);
    if (falhaDaTarefa) throw falhaDaTarefa;
  }

  async function quarentenar(
    motivo: MotivoQuarentena,
    arquivo: { nome: string; bytes?: Uint8Array; caminhoOriginal?: string },
    extra: { chave?: string | null; cnpj?: string | null } = {},
  ): Promise<void> {
    let caminho: string;
    if (arquivo.bytes) {
      caminho = `${lote.escritorioId}/quarentena/${lote.id}/${String(++sequenciaDaQuarentena).padStart(5, "0")}-${nomeSeguro(arquivo.nome)}`;
      await armazenamento.guardar("entrada", caminho, arquivo.bytes, "application/xml");
    } else if (arquivo.caminhoOriginal) {
      caminho = arquivo.caminhoOriginal;
      c.referenciados.add(caminho);
    } else {
      caminho = `${lote.escritorioId}/quarentena/${lote.id}/${NOME_DO_MARCADOR}`;
    }
    await repo.registrarQuarentena({
      escritorioId: lote.escritorioId,
      loteId: lote.id,
      origem: lote.origem,
      motivo,
      nomeArquivo: arquivo.nome.slice(0, 255),
      chave: extra.chave ?? null,
      cnpjEmitente: extra.cnpj ?? null,
      caminho,
    });
    resumo.quarentena++;
  }

  async function clienteDoEmitente(n: NotaLida): Promise<string> {
    const existente = carteira.get(n.emitente.cnpj);
    if (existente) return existente;
    let andamento = cadastrando.get(n.emitente.cnpj);
    if (!andamento) {
      andamento = repo
        .cadastrarCliente(lote.escritorioId, {
          cnpj: n.emitente.cnpj,
          razaoSocial: n.emitente.razaoSocial,
          uf: n.emitente.uf,
          municipioIbge: n.emitente.municipioIbge,
          simples: n.emitente.simples,
        })
        .then((r) => {
          if (r.criado) resumo.clientesNovos++;
          carteira.set(n.emitente.cnpj, r.clienteId);
          return r.clienteId;
        });
      cadastrando.set(n.emitente.cnpj, andamento);
    }
    return andamento;
  }

  async function tratarNota(nome: string, bytes: Uint8Array, nota: NotaLida): Promise<void> {
    const arquivo = { nome, bytes };
    const extra = { chave: nota.chave, cnpj: nota.emitente.cnpj };
    const emitenteNaCarteira = carteira.get(nota.emitente.cnpj) ?? null;
    const destinatarioNaCarteira = nota.destinatario.cnpj
      ? (carteira.get(nota.destinatario.cnpj) ?? null)
      : null;

    let clienteId: string;
    let situacao: "lida" | "fora_da_reforma" | "recebida";

    if (lote.origem === "link" && !lote.liberado) {
      // O link é de um cliente só: nota de outro CNPJ, mesmo da carteira, não entra por ele.
      if (!emitenteNaCarteira || emitenteNaCarteira !== clienteDoLink) {
        return quarentenar("cnpj_de_outro_cliente", arquivo, extra);
      }
      clienteId = emitenteNaCarteira;
      situacao = "lida";
    } else if (emitenteNaCarteira) {
      clienteId = emitenteNaCarteira;
      situacao = "lida";
    } else if (destinatarioNaCarteira) {
      clienteId = destinatarioNaCarteira;
      situacao = "recebida";
    } else if (origemDeRoteamento) {
      clienteId = await clienteDoEmitente(nota);
      situacao = "lida";
    } else {
      return quarentenar("cnpj_fora_da_carteira", arquivo, extra);
    }
    if (situacao === "lida" && nota.emitidaEm.slice(0, 4) < INICIO_DA_REFORMA) {
      situacao = "fora_da_reforma";
    }

    // No e-mail e no link a assinatura é confiada antes de aceitar; no upload ela só é registrada.
    let assinatura: AssinaturaDaNota = "ausente";
    let conferirDepois = false;
    if (origemDeRoteamento) {
      conferirDepois = temAssinatura(bytes);
    } else {
      assinatura = conferirAssinatura(bytes);
      if (assinatura === "ausente") return quarentenar("assinatura_ausente", arquivo, extra);
      if (assinatura === "invalida") return quarentenar("assinatura_invalida", arquivo, extra);
    }

    if (chavesDoLote.has(nota.chave)) {
      resumo.duplicadas++;
      return;
    }
    chavesDoLote.add(nota.chave);

    const caminhoXml = `${lote.escritorioId}/${lote.id}/${String(++sequenciaDoXml).padStart(5, "0")}.xml`;
    await armazenamento.guardar("xml", caminhoXml, bytes, "application/xml");
    const gravada = await repo.gravarNota({
      escritorioId: lote.escritorioId,
      clienteId,
      loteId: lote.id,
      chave: nota.chave,
      modelo: nota.modelo,
      numero: nota.numero,
      serie: nota.serie,
      emitidaEm: nota.emitidaEm,
      competencia: `${nota.competencia}-01`,
      situacao,
      assinatura,
      valorTotal: Number(nota.totais.vNF),
      caminhoXml,
      lida: nota,
      versaoLeitor: VERSAO_LEITOR,
      idRequisicao: c.idRequisicao,
    });
    if (!gravada.criada) {
      await armazenamento.remover("xml", [caminhoXml]);
      resumo.duplicadas++;
      return;
    }
    if (situacao === "recebida") resumo.recebidas++;
    else resumo.lidas++;

    if (conferirDepois) {
      const guardar = memoriaUsada + bytes.byteLength <= limiteDeMemoria;
      if (guardar) memoriaUsada += bytes.byteLength;
      c.pendentes.push({
        notaId: gravada.notaId,
        bytes: guardar ? bytes : null,
        caminho: caminhoXml,
      });
    }
  }

  async function tratarCancelamento(nome: string, bytes: Uint8Array, chave: string): Promise<void> {
    if (!/^[0-9]{44}$/.test(chave)) return quarentenar("fora_do_leiaute", { nome, bytes });
    if (!origemDeRoteamento) {
      // Cancelamento não passa pela conferência da nota; o CNPJ da chave tem de ser da carteira (ou do cliente do link).
      const dono = carteira.get(chave.slice(6, 20)) ?? null;
      if (!dono) return quarentenar("cnpj_fora_da_carteira", { nome, bytes }, { chave });
      if (lote.origem === "link" && dono !== clienteDoLink) {
        return quarentenar("cnpj_de_outro_cliente", { nome, bytes }, { chave });
      }
    }
    await repo.registrarCancelamento(lote.escritorioId, chave);
  }

  async function tratarXml(nome: string, bytes: Uint8Array): Promise<void> {
    resumo.recebidos++;
    try {
      const leitura = lerNota(bytes);
      switch (leitura.tipo) {
        case "nota":
          return await tratarNota(nome, bytes, leitura.nota);
        case "cancelamento":
          return await tratarCancelamento(nome, bytes, leitura.chave);
        case "nao_e_nota":
          return await quarentenar("nao_e_nota", { nome, bytes });
        case "fora_do_leiaute":
          return await quarentenar("fora_do_leiaute", { nome, bytes });
      }
    } catch (erro) {
      if (erro instanceof ErroTemporario || erro instanceof ErroDoLote) throw erro;
      log("arquivo_com_erro", { tipoDoErro: erro instanceof Error ? erro.name : typeof erro });
      await quarentenar("fora_do_leiaute", { nome, bytes });
    }
  }

  async function tratarArquivoDoZip(arquivo: ArquivoDoZip): Promise<void> {
    if (arquivo.tipo === "xml") return agendar(() => tratarXml(arquivo.nome, arquivo.bytes));
    resumo.recebidos++;
    return agendar(() =>
      quarentenar(arquivo.tipo === "xml_grande" ? "arquivo_grande" : "nao_e_nota", {
        nome: arquivo.nome,
      }),
    );
  }

  let ultimoProgresso = 0;
  async function mostrarProgresso(): Promise<void> {
    if (resumo.recebidos - ultimoProgresso < 250) return;
    ultimoProgresso = resumo.recebidos;
    await repo.atualizarProgresso(lote.id, resumo);
  }

  return {
    async ler(pasta: string, conferirPrazo: () => void): Promise<void> {
      carteira = await repo.carteira(lote.escritorioId);
      if (lote.origem === "link") {
        clienteDoLink = lote.linkEnvioId ? await repo.clienteDoLink(lote.linkEnvioId) : null;
      }
      const arquivos = await armazenamento.listar("entrada", `${lote.escritorioId}/${lote.id}/`);
      let temporarios = 0;

      for (const arquivo of arquivos.sort((a, b) => a.caminho.localeCompare(b.caminho))) {
        conferirPrazo();
        const nome = nomeDoArquivoEnviado(arquivo.caminho);
        const sufixo = /\.(xml|zip)$/i.exec(nome)?.[1]?.toLowerCase();
        if (sufixo === "zip") {
          const destino = join(pasta, `lote-${temporarios++}.zip`);
          await armazenamento.baixarParaArquivo("entrada", arquivo.caminho, destino);
          const orcamento = novoOrcamento();
          await percorrerZip(destino, {
            nivel: 0,
            orcamento,
            temporario: () => join(pasta, `lote-${temporarios++}.zip`),
            conferirPrazo,
            visitar: async (a) => {
              await tratarArquivoDoZip(a);
              await mostrarProgresso();
            },
          });
        } else if (sufixo === "xml") {
          if (arquivo.tamanho > LIMITES_DO_ZIP.xmlEmBytes) {
            resumo.recebidos++;
            await agendar(() =>
              quarentenar("arquivo_grande", { nome, caminhoOriginal: arquivo.caminho }),
            );
          } else {
            const bytes = await armazenamento.ler("entrada", arquivo.caminho);
            await agendar(() => tratarXml(nome, bytes));
          }
          await mostrarProgresso();
        } else {
          resumo.recebidos++;
          await agendar(() => quarentenar("nao_e_nota", { nome }));
        }
      }
      await esperarTudo();
    },
  };
}

/** O que sobrou do envio sai do Storage; o que a quarentena aponta fica até a pessoa resolver ou a retenção vencer. */
async function limparOsArquivos(
  deps: DependenciasDoLote,
  lote: LoteParaLer,
  referenciados: Set<string>,
): Promise<void> {
  try {
    const arquivos = await deps.armazenamento.listar("entrada", `${lote.escritorioId}/${lote.id}/`);
    const apagar = arquivos.map((a) => a.caminho).filter((c) => !referenciados.has(c));
    if (apagar.length > 0) await deps.armazenamento.remover("entrada", apagar);
  } catch {
    // o que ficar sai pela retenção; limpar nunca desfaz o lote
    deps.log("limpeza_do_lote_falhou", {});
  }
}

const LOTE_DE_CONFERENCIA = 200;

/**
 * Confere a XMLDSig das notas gravadas por upload e registra o resultado. Roda depois de o resumo do
 * lote estar fechado; nota que não chegar a ser conferida fica "ausente", nunca "válida".
 */
async function registrarAssinaturas(
  deps: DependenciasDoLote,
  escritorioId: string,
  pendentes: PendenteDeAssinatura[],
): Promise<void> {
  const limite = deps.agora().getTime() + (deps.prazoDasAssinaturasEmMs ?? CINCO_MINUTOS);
  let registradas = 0;
  for (let i = 0; i < pendentes.length; i += LOTE_DE_CONFERENCIA) {
    if (deps.agora().getTime() > limite) {
      deps.log("assinaturas_incompletas", { faltaram: pendentes.length - i });
      break;
    }
    const grupo = pendentes.slice(i, i + LOTE_DE_CONFERENCIA);
    const itens: { notaId: string; assinatura: AssinaturaDaNota }[] = [];
    for (const p of grupo) {
      let assinatura: AssinaturaDaNota;
      try {
        const bytes = p.bytes ?? (await deps.armazenamento.ler("xml", p.caminho));
        assinatura = conferirAssinatura(bytes);
      } catch {
        assinatura = "invalida";
      }
      p.bytes = null;
      itens.push({ notaId: p.notaId, assinatura });
    }
    await deps.repo.registrarAssinaturas(escritorioId, itens);
    registradas += itens.length;
    // devolve o laço de eventos entre um grupo e outro: o worker segue respondendo
    await new Promise((ok) => setImmediate(ok));
  }
  deps.log("assinaturas_registradas", { total: registradas });
}
