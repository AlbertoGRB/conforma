import type { Rotinas } from "../fila.ts";
import type { ContextoDoModulo } from "./contexto.ts";
import { alertarDonos, registrarQueda } from "./queda.ts";

const DIAS_COM_TEXTO = 90;
const DIAS_NO_ARQUIVO_DAS_FILAS = 30;
const MINUTOS_AGUARDANDO_O_QR = 30;

export function rotinasDeMensagens(c: ContextoDoModulo): Rotinas {
  return {
    /** Cron diário: o texto das mensagens some depois de 90 dias; o histórico fica. */
    async apagar_texto_mensagem(ctx) {
      const apagadas = await c.d.repo.apagarTextoAntigo(DIAS_COM_TEXTO);
      ctx.log("texto_apagado", { quantidade: apagadas });
    },

    /** Cron diário: o arquivo das filas lotes, analises, cobranca e rotinas guarda 30 dias. */
    async limpar_arquivo_das_filas(ctx) {
      const apagadas = await c.d.repo.limparArquivoDasFilas(DIAS_NO_ARQUIVO_DAS_FILAS);
      ctx.log("arquivo_das_filas_limpo", { quantidade: apagadas });
    },

    /** Cron de 5 em 5 minutos: confere na Evolution a situação real de cada número, caso um webhook se perca. */
    async conferir_whatsapp(ctx) {
      for (const numero of await c.d.repo.numerosParaConferir()) {
        let real: "conectado" | "desconectado" | "aguardando_qr";
        try {
          real = await c.d.canal().situacao(numero.instancia);
        } catch {
          // A Evolution fora do ar não prova que o número caiu: tenta de novo daqui a 5 minutos.
          ctx.log("conferir_whatsapp_falhou", { escritorioId: numero.escritorioId });
          continue;
        }

        if (numero.situacao === "conectado" && real !== "conectado") {
          await registrarQueda(c, numero);
        } else if (numero.situacao === "caiu" && real === "conectado") {
          await c.d.repo.atualizarNumero(numero.escritorioId, {
            situacao: "conectado",
            caiuEm: null,
          });
        } else if (numero.situacao === "caiu") {
          await alertarDonos(c, numero);
        } else if (numero.situacao === "aguardando_qr" && real === "conectado") {
          await c.d.repo.atualizarNumero(numero.escritorioId, {
            situacao: "conectado",
            caiuEm: null,
          });
        } else if (
          numero.situacao === "aguardando_qr" &&
          c.agora().getTime() - numero.atualizadoEm.getTime() > MINUTOS_AGUARDANDO_O_QR * 60_000
        ) {
          // QR que ninguém leu: volta para desconectado.
          await c.d.repo.atualizarNumero(numero.escritorioId, { situacao: "desconectado" });
        }
      }
    },
  };
}
