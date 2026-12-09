import {
  VERSAO_REGRAS,
  analisarNota,
  chaveDaVersaoDoMotor,
  entradaHash,
  projetar2027,
} from "@conforma/dominio/analise";
import type { AnaliseFeita, EntradaDaAnalise } from "@conforma/dominio/analise";
import type { MotorCalculo } from "@conforma/dominio/motor";
import { podeEscrever } from "@conforma/dominio/plano";
import type { SituacaoConta } from "@conforma/dominio/plano";
import { z } from "zod";
import { ErroTemporario, type PortaFila, type Registrador, type Rotinas } from "../fila.ts";
import type { LeitorDeXml, RepositorioDeAnalise } from "./portas.ts";

export const esquemaDaAnalise = z.strictObject({
  notaId: z.uuid(),
  escritorioId: z.uuid(),
  idRequisicao: z.string().min(1).max(100),
  motivo: z.literal("reanalise").optional(),
});
export type MensagemDeAnalise = z.output<typeof esquemaDaAnalise>;

/** Espera de volta à fila quando o motor está fora: 30 s, 1, 2, 4 e 8 minutos. */
export const ESPERAS_DO_MOTOR = [30, 60, 120, 240, 480] as const;
const LOTE_DA_VARREDURA = 500;
const LOTE_DA_NUMERACAO = 200;

export type DependenciasDoServico = {
  repositorio: RepositorioDeAnalise;
  leitor: LeitorDeXml;
  motor: () => MotorCalculo;
  fila: PortaFila;
  agora: () => Date;
  log: Registrador;
};

export type Desfecho =
  "gravada" | "ja_existia" | "nota_sumiu" | "pulada_nota" | "pulada_cliente" | "pulada_conta";

export function criarServicoDeAnalise(d: DependenciasDoServico) {
  async function processar(
    mensagem: MensagemDeAnalise,
    tentativas: number,
    log: Registrador = d.log,
  ): Promise<Desfecho> {
    const inicio = Date.now();
    const ctx = await d.repositorio.contexto(mensagem.notaId);
    if (!ctx || ctx.nota.escritorioId !== mensagem.escritorioId) return "nota_sumiu";
    if (ctx.nota.situacao !== "lida") return "pulada_nota";
    if (ctx.clienteSituacao !== "ativo") return "pulada_cliente";
    if (!podeEscrever(ctx.contaSituacao as SituacaoConta)) return "pulada_conta";

    const entrada: EntradaDaAnalise = {
      notaId: ctx.nota.id,
      nota: ctx.nota.lida,
      simples: {
        cAtivSN: ctx.cAtivSN,
        aliquotas: ctx.aliquotasSimples,
      },
      referencia: ctx.referencia,
      referencia2027: ctx.referencia2027,
    };
    const xmlDisponivel = ctx.nota.caminhoXml !== null && ctx.nota.xmlApagadoEm === null;
    const caminho = ctx.nota.caminhoXml;
    const feita = await analisarNota(entrada, {
      motor: d.motor(),
      xml: async () => (xmlDisponivel && caminho ? d.leitor.ler(caminho) : null),
    });

    if ("adiada" in feita) {
      const espera =
        ESPERAS_DO_MOTOR[Math.min(Math.max(tentativas - 1, 0), ESPERAS_DO_MOTOR.length - 1)];
      log("analise_adiada", { motivo: feita.motivo, esperaSegundos: espera ?? 30 });
      throw new ErroTemporario(`análise adiada: ${feita.motivo}`, espera ?? 30);
    }

    const criada = await d.repositorio.gravar(
      mensagem.escritorioId,
      mensagem.notaId,
      paraGravar(feita, entrada, ctx.leiauteAnterior, xmlDisponivel, Date.now() - inicio),
    );
    if (
      feita.resultado === "nao_apurado" &&
      feita.naoApurado.some((n) => n.motivo === "contrato_do_motor")
    ) {
      log("analise_alerta", { motivo: "contrato_do_motor" });
    }
    log("analise_feita", {
      resultado: feita.resultado,
      pendencias: feita.pendencias.length,
      duracaoMs: Date.now() - inicio,
      criada,
    });
    return criada ? "gravada" : "ja_existia";
  }

  const rotinas: Rotinas = {
    async varrer_analises(contexto) {
      const faltando = await d.repositorio.notasSemAnalise(LOTE_DA_VARREDURA);
      for (const n of faltando) {
        await d.fila.enviar("analises", {
          notaId: n.notaId,
          escritorioId: n.escritorioId,
          idRequisicao: `varredura-${contexto.idMensagem}`,
        });
      }
      contexto.log("varredura_de_analises", { enfileiradas: faltando.length });
    },
    async conferir_numeracao(contexto) {
      const feitas = await d.repositorio.recalcularNumeracao(LOTE_DA_NUMERACAO);
      contexto.log("numeracao_conferida", { chaves: feitas });
    },
    async conferir_cliente_sem_nota(contexto) {
      const novos = await d.repositorio.avaliarClientesSemNota(null);
      contexto.log("cliente_sem_nota_conferido", { novos });
    },
  };

  return { processar, rotinas };
}

/** Os valores monetários em bigint viram texto: o JSON não carrega bigint. */
function paraGravar(
  feita: AnaliseFeita,
  entrada: EntradaDaAnalise,
  leiauteAnterior: string | null,
  xmlDisponivel: boolean,
  duracaoMs: number,
): Record<string, unknown> {
  let conferencias = feita.conferencias;
  if (
    !xmlDisponivel &&
    conferencias.leiaute === "nao_conferido" &&
    (leiauteAnterior === "ok" || leiauteAnterior === "invalido")
  ) {
    conferencias = { ...conferencias, leiaute: "herdado" };
  }
  return {
    resultado: feita.resultado,
    simulado: feita.simulado,
    versaoRegras: VERSAO_REGRAS,
    versaoMotor: feita.versaoMotor,
    versaoMotorChave: chaveDaVersaoDoMotor(feita.versaoMotor),
    versaoLeitor: entrada.nota.versaoLeitor,
    entradaHash: entradaHash(entrada),
    conferencias,
    itens: feita.itens,
    naoApurado: feita.naoApurado,
    conferidos: feita.conferidos,
    duracaoMs,
    pendencias: feita.pendencias.map((p) => ({
      ...p,
      impactoCentavos: p.impactoCentavos === null ? null : String(p.impactoCentavos),
      impacto2027Centavos: (() => {
        const v = projetar2027(p, entrada.referencia2027);
        return v === null ? null : String(v);
      })(),
    })),
  };
}
