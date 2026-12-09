import { chaveDaVersao, montarTabelas } from "@conforma/dominio/classificacao";
import type { LeitorDeDadosAbertos } from "@conforma/motor-receita";
import { ErroTemporario, type Registrador, type Rotinas } from "../fila.ts";
import type { RepositorioDeTabelas } from "./portas.ts";

export type DependenciasDeTabelas = {
  repositorio: RepositorioDeTabelas;
  leitor: LeitorDeDadosAbertos;
  agora: () => Date;
  log: Registrador;
};

const ESPERA_SE_O_MOTOR_CAIR_EM_SEGUNDOS = 30 * 60;

/** Hoje no calendário de Brasília (UTC-3, sem horário de verão), no formato AAAA-MM-DD. */
function hojeEmBrasilia(agora: Date): string {
  return new Date(agora.getTime() - 3 * 3600 * 1000).toISOString().slice(0, 10);
}

/**
 * Rotina diária `copiar_tabelas_do_motor` (spec 009): copia as tabelas de classificação do motor
 * para o banco quando a versão muda. Motor fora do ar ou fora do contrato: tenta de novo mais
 * tarde e o que já está gravado fica como está.
 */
export function criarRotinasDeTabelas(d: DependenciasDeTabelas): Rotinas {
  return {
    async copiar_tabelas_do_motor() {
      const versao = await d.leitor.versao();
      if (!versao.ok) {
        d.log("tabelas_do_motor_sem_motor", { codigo: versao.erro.codigo });
        throw new ErroTemporario("motor indisponível", ESPERA_SE_O_MOTOR_CAIR_EM_SEGUNDOS);
      }
      const chave = chaveDaVersao(versao.dados);
      if ((await d.repositorio.versaoGravada()) === chave) {
        d.log("tabelas_do_motor_ja_copiadas", { versaoDb: versao.dados.versaoDb });
        return;
      }

      const lidas = await d.leitor.tabelas(hojeEmBrasilia(d.agora()));
      if (!lidas.ok) {
        d.log("tabelas_do_motor_nao_lidas", { codigo: lidas.erro.codigo });
        throw new ErroTemporario("motor indisponível", ESPERA_SE_O_MOTOR_CAIR_EM_SEGUNDOS);
      }

      const tabelas = montarTabelas(lidas.dados);
      if (!(await d.repositorio.trocar(tabelas))) {
        d.log("tabelas_do_motor_ja_copiadas", { versaoDb: versao.dados.versaoDb });
        return;
      }
      d.log("tabelas_do_motor_copiadas", {
        versaoApp: tabelas.versao.versaoApp,
        versaoDb: tabelas.versao.versaoDb,
        classificacoes: tabelas.classificacoes.length,
        ncms: tabelas.ncms.length,
        nbs: tabelas.nbs.length,
        vinculosNbs: tabelas.vinculosNbs.length,
      });
    },
  };
}
