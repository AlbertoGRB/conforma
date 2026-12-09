/**
 * Consumidor da fila `avisos` (spec 006): liga o aviso pedido pela pessoa ao Mensageiro (016).
 * A fila entrega pelo menos uma vez, então tudo aqui é idempotente: o aviso que já tem mensagem só
 * termina, a mensagem que já existe só é ligada, e o Mensageiro recebe a chave `aviso:{id}`.
 */
import type { Mensageiro } from "@conforma/dominio/mensagem";
import { z } from "zod";
import {
  definirConsumidor,
  ErroTemporario,
  type PortaFila,
  type Registrador,
  type Rotinas,
} from "../fila.ts";
import type { RepositorioDoAviso } from "./portas.ts";

export const esquemaDoAviso = z.strictObject({
  avisoId: z.uuid(),
  escritorioId: z.uuid(),
  idRequisicao: z.string().max(100),
});

export type ContextoDoAviso = {
  repo: RepositorioDoAviso;
  mensageiro: Mensageiro;
  fila: PortaFila;
  agora: () => Date;
  log: Registrador;
};

const DOIS_MINUTOS_MS = 2 * 60_000;
const UM_DIA_MS = 24 * 3600_000;
const ESPERA_DA_REPETICAO_SEGUNDOS = 30;

export function consumidorDoAviso(c: ContextoDoAviso) {
  return definirConsumidor({
    fila: "avisos",
    esquema: esquemaDoAviso,
    async processar(mensagem, { log }) {
      const aviso = await c.repo.contextoDoEnvio(mensagem.avisoId);
      if (!aviso || aviso.escritorioId !== mensagem.escritorioId) {
        log("aviso_inexistente", { avisoId: mensagem.avisoId });
        return;
      }
      if (aviso.situacao !== "pedido" || aviso.mensagemId) {
        log("aviso_ja_tratado", { avisoId: aviso.avisoId });
        return;
      }
      if (!aviso.contatoId || aviso.texto === null) {
        await c.repo.marcarFalhou(aviso.avisoId, "contato_removido");
        log("aviso_falhou", { avisoId: aviso.avisoId, motivo: "contato_removido" });
        return;
      }

      // A falha entre criar a mensagem e gravar o ponteiro cai aqui na repetição: só liga.
      let mensagemId = await c.repo.mensagemDoAviso(aviso.avisoId);
      if (!mensagemId) {
        try {
          ({ mensagemId } = await c.mensageiro.enfileirar({
            escritorioId: aviso.escritorioId,
            tipo: "aviso_cliente",
            destino: { contatoId: aviso.contatoId },
            preferencia: aviso.canalPedido,
            assunto: aviso.assunto,
            texto: aviso.texto,
            chaveDeduplicacao: `aviso:${aviso.avisoId}`,
          }));
        } catch {
          // Se o contato sumiu no meio, a próxima leitura vê `contatoId` nulo e fecha o aviso.
          throw new ErroTemporario(
            "o Mensageiro não aceitou o aviso",
            ESPERA_DA_REPETICAO_SEGUNDOS,
          );
        }
      }
      if (!(await c.repo.ligar(aviso.avisoId, mensagemId))) {
        throw new ErroTemporario("o aviso não ligou à mensagem", ESPERA_DA_REPETICAO_SEGUNDOS);
      }
      log("aviso_enfileirado", { avisoId: aviso.avisoId, canal: aviso.canalPedido });
    },
  });
}

/** Cron de 5 em 5 minutos: reenfileira o aviso parado e fecha o que passou de 24 horas. */
export function rotinaDeAvisos(c: ContextoDoAviso): Rotinas {
  return {
    async varrer_avisos(ctx) {
      let reenfileirados = 0;
      let falhados = 0;
      for (const parado of await c.repo.semMensagem(100)) {
        const idade = c.agora().getTime() - parado.criadoEm.getTime();
        if (idade > UM_DIA_MS) {
          await c.repo.marcarFalhou(parado.avisoId, "nao_enfileirado");
          falhados += 1;
        } else if (idade > DOIS_MINUTOS_MS) {
          await c.fila.enviar("avisos", {
            avisoId: parado.avisoId,
            escritorioId: parado.escritorioId,
            idRequisicao: parado.idRequisicao,
          });
          reenfileirados += 1;
        }
      }
      ctx.log("avisos_varridos", { reenfileirados, falhados });
    },
  };
}
