import type { MotorCalculo } from "@conforma/dominio/motor";
import { criarMotorReceita, lerConfig } from "@conforma/motor-receita";
import type { MontarModulo } from "../base.ts";
import { definirConsumidor } from "../fila.ts";
import { criarLeitorDeXml, criarRepositorioDeAnalise } from "./repositorio.ts";
import { criarServicoDeAnalise, esquemaDaAnalise } from "./servico.ts";

/** Quantos consumidores idênticos leem a fila `analises` ao mesmo tempo. */
export function concorrenciaDaAnalise(env: Record<string, string | undefined> = process.env) {
  const n = Number(env["ANALISE_CONCORRENCIA"] ?? 8);
  return Number.isInteger(n) && n >= 1 && n <= 64 ? n : 8;
}

/** Fila `analises` (spec 004), a varredura de notas sem análise e as rotinas de nota faltando. */
export const montar: MontarModulo = (base) => {
  let motor: MotorCalculo | null = null;
  const motorDaReceita = () => (motor ??= criarMotorReceita(lerConfig()));
  const servico = criarServicoDeAnalise({
    repositorio: criarRepositorioDeAnalise(base.banco),
    leitor: criarLeitorDeXml(base.banco),
    motor: motorDaReceita,
    fila: base.fila,
    agora: base.agora,
    log: base.log,
  });

  // Aquece a conexão e as versões dos motores; se faltar configuração, só avisa: a análise tenta de novo.
  try {
    void motorDaReceita()
      .aquecer()
      .catch(() => base.log("motor_nao_aquecido"));
  } catch {
    base.log("motor_nao_configurado");
  }

  const consumidores = Array.from({ length: concorrenciaDaAnalise() }, () =>
    definirConsumidor({
      fila: "analises",
      esquema: esquemaDaAnalise,
      visibilidadeSegundos: 120,
      quantidade: 2,
      maxTentativas: 8,
      async processar(mensagem, contexto) {
        await servico.processar(mensagem, contexto.tentativas, contexto.log);
      },
    }),
  );
  return { consumidores, rotinas: servico.rotinas };
};
