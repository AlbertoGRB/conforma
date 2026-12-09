import { createHash, randomBytes } from "node:crypto";
import type { Mensageiro } from "@conforma/dominio/mensagem";
import type { Registrador, Rotinas } from "../fila.ts";
import type { ArmazenamentoDoWorker, RepositorioDeRotinas } from "./portas.ts";

const POR_RODADA = 500;
const RODADAS_NO_MAXIMO = 40;
const VALIDADE_DO_LINK_EM_DIAS = 10;
const MESES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

export type DependenciasDasRotinas = {
  repo: RepositorioDeRotinas;
  armazenamento: ArmazenamentoDoWorker;
  mensageiro: Mensageiro;
  log: Registrador;
  agora: () => Date;
  /** Endereço público do web, sem barra no fim. */
  urlPublica: () => string;
  /** 32 bytes aleatórios em base64url, o formato do token do link. */
  novoToken?: () => string;
};

const tokenAleatorio = () => randomBytes(32).toString("base64url");
export const hashDoToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Dia do mês e mês anterior (AAAA-MM-01) no calendário de Brasília (UTC-3, sem horário de verão). */
export function calendarioDeBrasilia(agora: Date): { dia: number; anterior: string; mes: string } {
  const br = new Date(agora.getTime() - 3 * 3600 * 1000);
  const anterior = new Date(Date.UTC(br.getUTCFullYear(), br.getUTCMonth() - 1, 1));
  const ano = anterior.getUTCFullYear();
  const mes = anterior.getUTCMonth();
  return {
    dia: br.getUTCDate(),
    anterior: `${ano}-${String(mes + 1).padStart(2, "0")}-01`,
    mes: `${MESES[mes]} de ${ano}`,
  };
}

export function criarRotinasDaEntrada(deps: DependenciasDasRotinas): Rotinas {
  const { repo, armazenamento, log } = deps;

  /** Retenção: o XML sai do Storage primeiro e só então a nota é marcada; falhar no meio repete sem perder nada. */
  async function apagarXmlVencido(): Promise<void> {
    let apagados = 0;
    for (let rodada = 0; rodada < RODADAS_NO_MAXIMO; rodada++) {
      const vencidos = await repo.xmlsVencidos(POR_RODADA);
      if (vencidos.length === 0) break;
      await armazenamento.remover(
        "xml",
        vencidos.map((v) => v.caminho),
      );
      await repo.marcarXmlsApagados(vencidos.map((v) => v.notaId));
      apagados += vencidos.length;
    }
    log("xml_vencido_apagado", { total: apagados });
  }

  async function limparQuarentenaVencida(): Promise<void> {
    let apagadas = 0;
    for (let rodada = 0; rodada < RODADAS_NO_MAXIMO; rodada++) {
      const vencidas = await repo.quarentenasVencidas(POR_RODADA);
      if (vencidas.length === 0) break;
      await armazenamento.remover(
        "entrada",
        vencidas.map((v) => v.caminho),
      );
      await repo.apagarQuarentenas(vencidas.map((v) => v.id));
      apagadas += vencidas.length;
    }
    log("quarentena_vencida_apagada", { total: apagadas });
  }

  /** No dia escolhido, manda o link de envio aos contatos dos clientes que ainda não mandaram nota do mês anterior. */
  async function pedirNotas(): Promise<void> {
    const agora = deps.agora();
    const { dia, anterior, mes } = calendarioDeBrasilia(agora);
    const escritorios = await repo.escritoriosDoPedido(dia);
    let pedidos = 0;
    for (const escritorio of escritorios) {
      try {
        const clientes = await repo.clientesSemNota(escritorio.escritorioId, anterior);
        for (const cliente of clientes) {
          if (cliente.contatos.length === 0) continue;
          const token = (deps.novoToken ?? tokenAleatorio)();
          await repo.criarLink({
            escritorioId: escritorio.escritorioId,
            clienteId: cliente.clienteId,
            tokenHash: hashDoToken(token),
            expiraEm: new Date(agora.getTime() + VALIDADE_DO_LINK_EM_DIAS * 24 * 3600 * 1000),
          });
          const link = `${deps.urlPublica()}/enviar/${token}`;
          for (const contato of cliente.contatos) {
            await deps.mensageiro.enfileirar({
              escritorioId: escritorio.escritorioId,
              tipo: "pedido_notas",
              destino: { contatoId: contato.contatoId },
              preferencia: "email",
              assunto: `Envie as notas fiscais de ${mes}`,
              texto:
                `${escritorio.nome} pede as notas fiscais de ${mes}. ` +
                `Envie os arquivos XML ou ZIP por este link seguro, válido por ${VALIDADE_DO_LINK_EM_DIAS} dias: ${link}`,
              chaveDeduplicacao: `pedido_notas:${cliente.clienteId}:${anterior}`,
            });
            pedidos++;
          }
        }
      } catch (erro) {
        // um escritório com problema não impede os outros
        log("pedido_falhou", { tipoDoErro: erro instanceof Error ? erro.name : typeof erro });
      }
    }
    log("pedidos_enfileirados", { escritorios: escritorios.length, pedidos });
  }

  return {
    apagar_xml_vencido: apagarXmlVencido,
    limpar_quarentena_vencida: limparQuarentenaVencida,
    pedir_notas: pedirNotas,
  };
}
