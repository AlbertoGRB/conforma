import {
  FUSO_DO_ESCRITORIO,
  hashDoDestino,
  limitesDoDia,
  mascararTelefone,
} from "@conforma/dominio/mensagem";
import type { z } from "zod";
import { dependencias } from "../dependencias";
import { ErroDeRota } from "../erros";
import type { Contexto } from "../portas";
import { limitarTaxa } from "../limitar-taxa";
import { paginar } from "../respostas";
import type {
  ConfigWhatsapp,
  MensagemHistorico,
  QrCode,
  SituacaoDoQr,
  atualizarWhatsappEntrada,
  listarMensagensConsulta,
} from "@/shared/contratos/v1-whatsapp";
import { dependenciasDaWhatsapp } from "./dependencias";
import type { ConfigLinha } from "./portas";

const TEXTO_DO_TESTE =
  "Teste do Conforma: o WhatsApp de avisos do seu escritório está funcionando. Não precisa responder.";
const RESPOSTA_PADRAO =
  "Este número envia só avisos do escritório e não recebe mensagens. Para falar com a gente, use o canal de atendimento.";

const REGRA = (codigo: string, mensagem: string) =>
  new ErroDeRota("REGRA_DE_NEGOCIO", mensagem, [{ campo: "whatsapp", codigo }]);

/** Qualquer falha do canal (rede, 5xx, chave recusada) chega à pessoa do mesmo jeito, sem detalhe do provedor. */
async function pelaEvolution<T>(chamada: () => Promise<T>): Promise<T> {
  try {
    return await chamada();
  } catch (erro) {
    if (erro instanceof ErroDeRota) throw erro;
    if (erro instanceof Error && erro.name === "ErroEvolution") {
      throw REGRA(
        "whatsapp_indisponivel",
        "O WhatsApp está indisponível agora. Tente de novo em instantes.",
      );
    }
    throw erro;
  }
}

async function configDaTela(ctx: Contexto, linha: ConfigLinha | null): Promise<ConfigWhatsapp> {
  const d = await dependencias();
  const w = await dependenciasDaWhatsapp();
  const dia = limitesDoDia(d.agora(), FUSO_DO_ESCRITORIO);
  const enviadasHoje = linha
    ? await w.repositorio.enviadasNoDia(ctx.escritorioId, dia.inicio, dia.fim)
    : 0;
  return {
    situacao: linha?.situacao ?? "desconectado",
    numeroMascarado: linha?.numeroMascarado ?? null,
    tetoDiario: linha?.tetoDiario ?? 150,
    janela: { inicio: linha?.janelaInicio ?? "08:00", fim: linha?.janelaFim ?? "20:00" },
    respostaAutomatica: linha?.respostaAutomatica ?? RESPOSTA_PADRAO,
    canalAtendimento: linha?.canalAtendimento ?? null,
    enviadasHoje,
  };
}

export async function obterWhatsapp(ctx: Contexto): Promise<ConfigWhatsapp> {
  const w = await dependenciasDaWhatsapp();
  return configDaTela(ctx, await w.repositorio.configuracao(ctx.escritorioId));
}

export async function atualizarWhatsapp(
  ctx: Contexto,
  entrada: z.output<typeof atualizarWhatsappEntrada>,
): Promise<ConfigWhatsapp> {
  const w = await dependenciasDaWhatsapp();
  const linha = await w.repositorio.atualizarConfiguracao(ctx.escritorioId, {
    ...(entrada.tetoDiario !== undefined ? { tetoDiario: entrada.tetoDiario } : {}),
    ...(entrada.janela
      ? { janelaInicio: entrada.janela.inicio, janelaFim: entrada.janela.fim }
      : {}),
    ...(entrada.respostaAutomatica !== undefined
      ? { respostaAutomatica: entrada.respostaAutomatica }
      : {}),
    ...(entrada.canalAtendimento !== undefined
      ? { canalAtendimento: entrada.canalAtendimento || null }
      : {}),
  });
  if (!linha) {
    throw REGRA("whatsapp_nao_conectado", "Conecte o número antes de ajustar a configuração.");
  }
  return configDaTela(ctx, linha);
}

export async function conectarWhatsapp(ctx: Contexto): Promise<QrCode> {
  const d = await dependencias();
  const w = await dependenciasDaWhatsapp();
  const existente = await w.repositorio.instancia(ctx.escritorioId);
  if (existente?.situacao === "conectado") {
    throw REGRA("ja_conectado", "O número já está conectado. Desconecte antes de conectar outro.");
  }

  // Uma tentativa anterior sem QR lido some antes de abrir outra; se já não existe, tudo bem.
  if (existente) await w.canal.desconectar(existente.instancia).catch(() => undefined);

  const nome = w.novoNomeDeInstancia();
  const segredo = w.novoSegredo();
  const url = new URL(`/api/v1/webhooks/whatsapp/${nome}`, d.urlPublica()).toString();
  const { token } = await pelaEvolution(() => w.canal.criarInstancia(nome, { url, segredo }));
  try {
    await w.repositorio.prepararInstancia({
      escritorioId: ctx.escritorioId,
      instancia: nome,
      segredo: JSON.stringify({ token, segredo }),
      confirmouEm: d.agora(),
    });
  } catch (erro) {
    await w.canal.desconectar(nome).catch(() => undefined);
    throw erro;
  }

  const qr = await pelaEvolution(() => w.canal.qrCode(nome));
  if ("conectado" in qr) {
    throw REGRA("ja_conectado", "O número já está conectado.");
  }
  return qr;
}

export async function qrDoWhatsapp(ctx: Contexto): Promise<SituacaoDoQr> {
  const w = await dependenciasDaWhatsapp();
  const instancia = await w.repositorio.instancia(ctx.escritorioId);
  if (!instancia || instancia.situacao === "desconectado") {
    throw new ErroDeRota("NAO_ENCONTRADO", "Nenhuma conexão em andamento.");
  }
  if (instancia.situacao === "conectado") return { situacao: "conectado" };
  const qr = await pelaEvolution(() => w.canal.qrCode(instancia.instancia));
  return "conectado" in qr ? { situacao: "conectado" } : qr;
}

export async function desconectarWhatsapp(ctx: Contexto): Promise<void> {
  const w = await dependenciasDaWhatsapp();
  const instancia = await w.repositorio.instancia(ctx.escritorioId);
  if (!instancia) return;
  // Se a Evolution está fora do ar, a conexão não pode ser dada como encerrada.
  await pelaEvolution(() => w.canal.desconectar(instancia.instancia));
  await w.repositorio.limparInstancia(ctx.escritorioId);
}

export async function enviarTesteWhatsapp(ctx: Contexto, telefone: string): Promise<void> {
  const d = await dependencias();
  const w = await dependenciasDaWhatsapp();
  const instancia = await w.repositorio.instancia(ctx.escritorioId);
  if (instancia?.situacao !== "conectado") {
    throw REGRA("whatsapp_desconectado", "Conecte o número antes de enviar um teste.");
  }
  // A cota de 3 por dia só gasta com teste que de fato vai sair: corpo inválido e número fora do ar não contam.
  await limitarTaxa("whatsapp_teste", ctx.escritorioId);
  const agora = d.agora();
  const mensagemId = await w.repositorio.gravarTeste(ctx.escritorioId, {
    destinoMascarado: mascararTelefone(telefone),
    destinoHash: hashDoDestino(telefone, w.segredoDoDestino),
    chaveDeduplicacao: `teste-${d.novoToken()}`,
    texto: TEXTO_DO_TESTE,
    agendadaPara: agora,
  });
  // O número vai só na fila, enquanto a mensagem espera; a tabela guarda a máscara e o hash.
  await w.filas.enviar("mensagens", { mensagemId, preferencia: "whatsapp", telefone });
}

export async function listarMensagens(
  ctx: Contexto,
  consulta: z.output<typeof listarMensagensConsulta>,
): Promise<{ mensagens: MensagemHistorico[]; paginacao: ReturnType<typeof paginar> }> {
  const w = await dependenciasDaWhatsapp();
  const { itens, total } = await w.repositorio.mensagens(ctx.escritorioId, consulta);
  return {
    mensagens: itens.map((m) => ({ ...m })),
    paginacao: paginar(total, consulta.pagina, consulta.porPagina),
  };
}
