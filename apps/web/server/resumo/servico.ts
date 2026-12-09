import { hashDoDestino, mascararTelefone } from "@conforma/dominio/mensagem";
import {
  diaDeBrasilia,
  listaDoResumo,
  resumoVazio,
  type PapelDoResumo,
} from "@conforma/dominio/resumo";
import type {
  PedidoDeCodigoDoResumo,
  PreferenciaDoResumo,
  ResultadoDoDescadastro,
  ResumoDeHoje,
} from "@/shared/contratos/v1-resumo";
import type { salvarPreferenciaDoResumoEntrada } from "@/shared/contratos/v1-resumo";
import type { z } from "zod";
import { dependencias } from "../dependencias";
import { ErroDeRota } from "../erros";
import type { Contexto } from "../portas";
import { hashDoToken } from "../token";
import { dependenciasDaWhatsapp } from "../whatsapp/dependencias";
import { dependenciasDoResumo } from "./dependencias";
import type { ResultadoDaConfirmacao } from "./portas";

/**
 * A tela "Resumo de hoje": os fatos e a lista saem do banco na hora e o texto é o que o worker
 * já escreveu para a pessoa. Esta função não chama a IA: abrir a tela não gasta o teto do mês.
 */
export async function resumoDeHoje(ctx: Contexto): Promise<ResumoDeHoje> {
  const d = await dependenciasDoResumo();
  const dia = diaDeBrasilia(d.agora());
  const papel: PapelDoResumo = ctx.papel;
  const [fatos, texto] = await Promise.all([
    d.repositorio.fatosDeHoje(ctx.escritorioId),
    d.repositorio.textoDoDia(ctx.escritorioId, ctx.usuarioId, dia),
  ]);
  return {
    dia,
    papel: ctx.papel,
    vazio: resumoVazio(fatos),
    lista: listaDoResumo(fatos, papel),
    texto,
  };
}

const VALIDADE_DO_CODIGO_MINUTOS = 10;

const REGRA = (campo: string, codigo: string, mensagem: string) =>
  new ErroDeRota("REGRA_DE_NEGOCIO", mensagem, [{ campo, codigo }]);

async function whatsappDoEscritorioConectado(escritorioId: string): Promise<boolean> {
  const w = await dependenciasDaWhatsapp();
  return (await w.repositorio.instancia(escritorioId))?.situacao === "conectado";
}

export async function preferenciaDoResumo(ctx: Contexto): Promise<PreferenciaDoResumo> {
  const d = await dependenciasDoResumo();
  const [gravada, conectado] = await Promise.all([
    d.repositorio.preferencia(ctx.escritorioId, ctx.usuarioId),
    whatsappDoEscritorioConectado(ctx.escritorioId),
  ]);
  return { ...gravada, whatsappDoEscritorioConectado: conectado };
}

/** Liga ou desliga o e-mail e retira o número. Ligar o número só pelo código (`pedirCodigoDoResumo`). */
export async function salvarPreferenciaDoResumo(
  ctx: Contexto,
  entrada: z.output<typeof salvarPreferenciaDoResumoEntrada>,
): Promise<PreferenciaDoResumo> {
  const d = await dependenciasDoResumo();
  const gravada = await d.repositorio.salvarPreferencia(ctx.escritorioId, {
    emailLigado: entrada.emailLigado,
    retirarWhatsapp: entrada.retirarWhatsapp,
  });
  return {
    ...gravada,
    whatsappDoEscritorioConectado: await whatsappDoEscritorioConectado(ctx.escritorioId),
  };
}

/** O hash leva o segredo do servidor: seis dígitos sozinhos se adivinham a partir do hash em segundos. */
function hashDoCodigo(segredo: string, ctx: Contexto, codigo: string): string {
  return hashDoDestino(`codigo-resumo:${ctx.escritorioId}:${ctx.usuarioId}:${codigo}`, segredo);
}

/**
 * Manda um código de 6 dígitos, pelo WhatsApp do escritório, ao número que a pessoa informou. O número só
 * vira o destino do resumo depois que ela digita o código: número errado nunca recebe dado do escritório.
 * O banco guarda só o hash do código; o texto da mensagem some quando o número é confirmado.
 */
export async function pedirCodigoDoResumo(
  ctx: Contexto,
  telefone: string,
): Promise<PedidoDeCodigoDoResumo> {
  const g = await dependencias();
  const w = await dependenciasDaWhatsapp();
  const d = await dependenciasDoResumo();
  if (!(await whatsappDoEscritorioConectado(ctx.escritorioId))) {
    throw REGRA(
      "whatsapp",
      "whatsapp_do_escritorio_desconectado",
      "O WhatsApp do escritório não está conectado. Conecte o número em Configurações antes de ligar o resumo por WhatsApp.",
    );
  }

  const codigo = d.novoCodigo();
  const agora = g.agora();
  const guardado = await d.codigos.guardar({
    escritorioId: ctx.escritorioId,
    usuarioId: ctx.usuarioId,
    telefone,
    codigoHash: hashDoCodigo(w.segredoDoDestino, ctx, codigo),
    validadeMinutos: VALIDADE_DO_CODIGO_MINUTOS,
  });
  if (!guardado) throw new ErroDeRota("SEM_PERMISSAO", "Você não faz parte deste escritório.");

  // A chave `codigo-resumo-` é como o banco acha, e apaga, o texto desta mensagem depois.
  const mensagemId = await w.repositorio.gravarTeste(ctx.escritorioId, {
    destinoMascarado: mascararTelefone(telefone),
    destinoHash: hashDoDestino(telefone, w.segredoDoDestino),
    chaveDeduplicacao: `codigo-resumo-${g.novoToken()}`,
    texto: `Seu código para ligar o resumo da manhã do Conforma neste WhatsApp: ${codigo}. Vale por ${VALIDADE_DO_CODIGO_MINUTOS} minutos. Se não foi você, ignore esta mensagem.`,
    agendadaPara: agora,
  });
  await d.codigos.ligarAMensagem(ctx.escritorioId, ctx.usuarioId, mensagemId);
  // O número vai só na fila, enquanto a mensagem espera; a tabela guarda a máscara e o hash.
  await w.filas.enviar("mensagens", { mensagemId, preferencia: "whatsapp", telefone });
  return {
    validoAte: new Date(agora.getTime() + VALIDADE_DO_CODIGO_MINUTOS * 60_000).toISOString(),
  };
}

const RECUSAS: Record<Exclude<ResultadoDaConfirmacao, "confirmado">, [string, string]> = {
  invalido: ["codigo_invalido", "Código incorreto. Confira o que chegou no WhatsApp."],
  expirado: ["codigo_expirado", "O código venceu. Peça um novo."],
  esgotado: ["tentativas_esgotadas", "Muitas tentativas erradas. Peça um novo código."],
  sem_pedido: ["sem_pedido", "Peça um código antes de confirmar."],
};

export async function confirmarTelefoneDoResumo(
  ctx: Contexto,
  codigo: string,
): Promise<PreferenciaDoResumo> {
  const w = await dependenciasDaWhatsapp();
  const d = await dependenciasDoResumo();
  const resultado = await d.codigos.confirmar(
    ctx.escritorioId,
    ctx.usuarioId,
    hashDoCodigo(w.segredoDoDestino, ctx, codigo),
  );
  if (resultado !== "confirmado") {
    const [codigoDoErro, mensagem] = RECUSAS[resultado];
    throw REGRA("codigo", codigoDoErro, mensagem);
  }
  return preferenciaDoResumo(ctx);
}

/** Vale uma vez. Token errado, usado ou vencido responde igual: nada a descobrir por tentativa. */
export async function descadastrarDoResumo(token: string): Promise<ResultadoDoDescadastro> {
  const d = await dependenciasDoResumo();
  if (token.trim() === "") throw new ErroDeRota("VALIDACAO", "Link inválido.");
  return { descadastrado: await d.descadastro.descadastrar(hashDoToken(token)) };
}
