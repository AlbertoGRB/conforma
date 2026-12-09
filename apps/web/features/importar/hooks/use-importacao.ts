import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { mensagemParaPessoa } from "@/shared/lib/chamar-api";
import { avisarQueEnviou, criarLote } from "../api/lotes";
import { enviarParaOArmazenamento } from "../api/armazenamento";
import type { ArquivoEscolhido } from "../model/arquivos";
import { CHAVES_DOS_LOTES } from "../model/lote";

const ENVIOS_AO_MESMO_TEMPO = 4;

export type Importacao =
  | { fase: "parada" }
  | { fase: "enviando"; bytesEnviados: number; bytesTotais: number; arquivos: number }
  | { fase: "falhou"; mensagem: string };

/**
 * Cria o lote, manda cada arquivo para o Storage, avisa que terminou e entrega o id do lote
 * para a tela acompanhar. A URL de cada arquivo vale uma vez só, então falha pede começar de novo.
 */
export function useImportacao() {
  const cliente = useQueryClient();
  const [importacao, setImportacao] = useState<Importacao>({ fase: "parada" });
  const [loteId, setLoteId] = useState<string | null>(null);
  const cancelamento = useRef<AbortController | null>(null);

  useEffect(() => () => cancelamento.current?.abort(), []);

  const iniciar = useCallback(
    async (escolhidos: ArquivoEscolhido[]) => {
      cancelamento.current?.abort();
      const controle = new AbortController();
      cancelamento.current = controle;
      const bytesTotais = escolhidos.reduce((soma, e) => soma + e.arquivo.size, 0);
      const enviadosPorArquivo = escolhidos.map(() => 0);
      const mostrar = () =>
        setImportacao({
          fase: "enviando",
          bytesEnviados: enviadosPorArquivo.reduce((soma, b) => soma + b, 0),
          bytesTotais,
          arquivos: escolhidos.length,
        });

      setLoteId(null);
      mostrar();
      try {
        const criado = await criarLote({
          arquivos: escolhidos.map((e) => ({
            nome: e.arquivo.name,
            tipo: e.tipo,
            tamanho: e.arquivo.size,
          })),
        });

        let proximo = 0;
        const enviarFila = async () => {
          while (proximo < escolhidos.length) {
            const i = proximo++;
            const { arquivo, tipo } = escolhidos[i]!;
            const envio =
              criado.envios[i]?.nome === arquivo.name
                ? criado.envios[i]
                : criado.envios.find((e) => e.nome === arquivo.name);
            if (!envio) throw new Error(`sem endereço de envio para o arquivo ${i + 1}`);
            await enviarParaOArmazenamento(
              envio.url,
              arquivo,
              tipo,
              (bytes) => {
                enviadosPorArquivo[i] = bytes;
                mostrar();
              },
              controle.signal,
            );
          }
        };
        try {
          await Promise.all(
            Array.from({ length: Math.min(ENVIOS_AO_MESMO_TEMPO, escolhidos.length) }, enviarFila),
          );
        } catch {
          if (controle.signal.aborted) return;
          setImportacao({
            fase: "falhou",
            mensagem:
              "Não conseguimos enviar todos os arquivos. Confira a internet e comece de novo.",
          });
          return;
        }

        const lote = await avisarQueEnviou(criado.lote.id);
        if (controle.signal.aborted) return;
        cliente.setQueryData(CHAVES_DOS_LOTES.um(lote.id), lote);
        void cliente.invalidateQueries({ queryKey: CHAVES_DOS_LOTES.todos });
        setImportacao({ fase: "parada" });
        setLoteId(lote.id);
      } catch (erro) {
        if (controle.signal.aborted) return;
        setImportacao({ fase: "falhou", mensagem: mensagemParaPessoa(erro) });
      }
    },
    [cliente],
  );

  const reiniciar = useCallback(() => {
    cancelamento.current?.abort();
    setImportacao({ fase: "parada" });
    setLoteId(null);
  }, []);

  return { importacao, loteId, iniciar, reiniciar, abrirLote: setLoteId };
}
