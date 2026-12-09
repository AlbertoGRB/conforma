import {
  diaDaData,
  diaDeBrasilia,
  diasAte,
  situacaoPelaData,
  type SituacaoConta,
} from "@conforma/dominio/plano";
import type { CanalWhatsApp } from "@conforma/dominio/mensagem";
import { ErroDoAsaas, type PortaAsaas } from "../../../web/adapters/asaas/cliente.ts";
import { ErroTemporario, type Registrador, type Rotinas } from "../fila.ts";
import type { Avisar } from "./avisos.ts";
import type { AssinaturaDaConta, RepositorioDeCobranca } from "./portas.ts";

export type DependenciasDaCobranca = {
  repositorio: RepositorioDeCobranca;
  /** Preguiçoso: só lê ASAAS_URL e ASAAS_API_KEY quando chega o primeiro evento de pagamento. */
  asaas: () => PortaAsaas;
  /** Preguiçoso: só lê EVOLUTION_URL e EVOLUTION_API_KEY quando há instância para apagar. */
  evolution: () => Pick<CanalWhatsApp, "desconectar">;
  avisar: Avisar;
  agora: () => Date;
  log: Registrador;
};

const ESPERA_DO_ASAAS_SEGUNDOS = 60;
const SITUACOES_QUE_O_PAGAMENTO_LIBERA: SituacaoConta[] = ["teste", "atrasada", "suspensa"];

export function criarServicoDeCobranca(deps: DependenciasDaCobranca) {
  const { repositorio, avisar, log } = deps;

  /** Recalcula pelas datas e grava se mudou. Devolve a situação que ficou. */
  async function aplicarSituacaoPelaData(conta: AssinaturaDaConta): Promise<SituacaoConta> {
    const vencimentos = (await repositorio.vencimentosEmAberto(conta.escritorioId)).sort();
    const nova = situacaoPelaData(
      {
        situacao: conta.situacao,
        testeAte: conta.testeAte,
        vencimentoAberto: vencimentos[0] ? new Date(`${vencimentos[0]}T00:00:00.000Z`) : null,
        canceladaEm: conta.canceladaEm,
      },
      deps.agora(),
    );
    if (nova !== conta.situacao) {
      await repositorio.guardarConta(conta.escritorioId, { situacao: nova });
      log("situacao_da_conta_mudou", { de: conta.situacao, para: nova });
      if (nova === "suspensa") await avisar(conta.escritorioId, "conta_suspensa");
    }
    return nova;
  }

  /**
   * O webhook só avisa: aqui o worker pergunta ao Asaas o que aconteceu de verdade e só então muda
   * a conta. "Pago" no webhook com a cobrança pendente na API não libera ninguém.
   */
  async function processarEvento(eventoId: string): Promise<void> {
    const evento = await repositorio.evento(eventoId);
    if (!evento) throw new Error("evento do Asaas não encontrado");
    if (evento.processadoEm) return;

    const encerrar = (erro: string | null) =>
      repositorio.marcarEventoProcessado(evento.id, deps.agora(), erro);

    if (!evento.objetoId) return encerrar("sem_objeto");

    if (!evento.tipo.startsWith("PAYMENT_")) {
      // Eventos de assinatura só interessam se a assinatura é nossa; a situação vem dos pagamentos.
      const conhecida = await repositorio.assinaturaPorAsaas(evento.objetoId);
      return encerrar(conhecida ? null : "assinatura_desconhecida");
    }

    let pagamento;
    try {
      pagamento = await deps.asaas().buscarCobranca(evento.objetoId);
    } catch (erro) {
      if (erro instanceof ErroDoAsaas && erro.temporario) {
        throw new ErroTemporario("Asaas indisponível", ESPERA_DO_ASAAS_SEGUNDOS);
      }
      if (erro instanceof ErroDoAsaas && erro.status === 404)
        return encerrar("cobranca_inexistente");
      await encerrar("asaas_recusou");
      throw erro;
    }

    const conta = pagamento.assinaturaId
      ? await repositorio.assinaturaPorAsaas(pagamento.assinaturaId)
      : null;
    if (!conta || (conta.asaasClienteId && conta.asaasClienteId !== pagamento.clienteId)) {
      return encerrar("assinatura_desconhecida");
    }

    await repositorio.guardarCobranca(conta.escritorioId, {
      asaasId: pagamento.id,
      valorCentavos: pagamento.valorCentavos,
      vencimento: pagamento.vencimento,
      situacao: pagamento.situacao,
      forma: pagamento.forma,
      linkFatura: pagamento.linkFatura,
      pagaEm: pagamento.pagaEm,
    });

    const mudancas: Parameters<RepositorioDeCobranca["guardarConta"]>[1] = {};
    // A descida de plano agendada entra quando o Asaas gera a fatura do ciclo seguinte.
    if (evento.tipo === "PAYMENT_CREATED" && conta.planoProximo) {
      mudancas.plano = conta.planoProximo;
      mudancas.planoProximo = null;
    }
    let situacao = conta.situacao;
    if (pagamento.situacao === "paga") {
      if (SITUACOES_QUE_O_PAGAMENTO_LIBERA.includes(conta.situacao)) {
        situacao = "ativa";
        mudancas.situacao = "ativa";
      }
      try {
        const assinatura = await deps.asaas().buscarAssinatura(pagamento.assinaturaId!);
        mudancas.proximoVencimento = assinatura.proximoVencimento;
      } catch (erro) {
        if (erro instanceof ErroDoAsaas && erro.temporario) {
          throw new ErroTemporario("Asaas indisponível", ESPERA_DO_ASAAS_SEGUNDOS);
        }
        // sem a próxima data a conta é liberada do mesmo jeito; a data chega no próximo pagamento
        log("proximo_vencimento_indisponivel", {});
      }
    }
    if (Object.keys(mudancas).length > 0) {
      await repositorio.guardarConta(conta.escritorioId, mudancas);
    }
    await aplicarSituacaoPelaData({ ...conta, ...mudancas, situacao });
    await encerrar(null);
  }

  /** Rotina diária: situações pelas datas e os avisos do teste (D-3, D-1) e do atraso (1º dia). */
  async function recalcularSituacoes(): Promise<void> {
    const hoje = deps.agora();
    const contas = await repositorio.contasEmDia();
    for (const conta of contas) {
      try {
        const situacao = await aplicarSituacaoPelaData(conta);
        if (situacao === "teste") {
          const dias = diasAte(conta.testeAte, hoje);
          if (dias === 3) await avisar(conta.escritorioId, "teste_d3");
          if (dias === 1) await avisar(conta.escritorioId, "teste_d1");
        }
        if (situacao === "atrasada") {
          const [aberto] = (await repositorio.vencimentosEmAberto(conta.escritorioId)).sort();
          if (
            aberto &&
            diaDeBrasilia(hoje) - diaDaData(new Date(`${aberto}T00:00:00.000Z`)) === 1
          ) {
            await avisar(conta.escritorioId, "fatura_vencida");
          }
        }
      } catch (erro) {
        // uma conta com problema não impede as outras
        log("recalculo_falhou", { tipoDoErro: erro instanceof Error ? erro.name : typeof erro });
      }
    }
    log("situacoes_recalculadas", { contas: contas.length });
  }

  /** Rotina diária: avisa o cancelamento, avisa aos 60 e 85 dias e apaga aos 90. */
  async function apagarContasCanceladas(): Promise<void> {
    const hoje = deps.agora();
    const contas = await repositorio.contasCanceladas();
    for (const conta of contas) {
      try {
        if (conta.apagarEm && conta.apagarEm.getTime() <= hoje.getTime()) {
          // instância, segredo, arquivos e usuários antes do escritório: se algo falhar, o escritório
          // continua com seus vínculos e a rotina repete no dia seguinte. Instância que já não
          // existe na Evolution não é erro (o `desconectar` tolera 404).
          const instancia = await repositorio.instanciaDoWhatsapp(conta.escritorioId);
          if (instancia) await deps.evolution().desconectar(instancia);
          await repositorio.apagarSegredoDoWhatsapp(conta.escritorioId);
          await repositorio.apagarArquivos(conta.escritorioId);
          await repositorio.apagarUsuarios(
            await repositorio.usuariosSoDesteEscritorio(conta.escritorioId),
          );
          await repositorio.apagarEscritorio(conta.escritorioId);
          log("escritorio_apagado", {});
          continue;
        }
        if (!conta.canceladaEm) continue;
        const dias = diaDeBrasilia(hoje) - diaDeBrasilia(conta.canceladaEm);
        if (dias === 1) await avisar(conta.escritorioId, "conta_cancelada");
        if (dias === 60) await avisar(conta.escritorioId, "exclusao_60");
        if (dias === 85) await avisar(conta.escritorioId, "exclusao_85");
      } catch (erro) {
        log("exclusao_falhou", { tipoDoErro: erro instanceof Error ? erro.name : typeof erro });
      }
    }
  }

  const rotinas: Rotinas = {
    recalcular_situacoes: recalcularSituacoes,
    apagar_contas_canceladas: apagarContasCanceladas,
  };

  return { processarEvento, recalcularSituacoes, apagarContasCanceladas, rotinas };
}
