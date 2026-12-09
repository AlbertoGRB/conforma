"use client";

import { useEu } from "@/features/sessao";
import { formatarTamanho } from "@/shared/lib/tamanho-de-arquivo";
import { Aviso } from "@/shared/ui/aviso";
import { Botao } from "@/shared/ui/botao";
import { Bloco, CabecalhoDePagina } from "@/shared/ui/cabecalho-de-pagina";
import { useImportacao, type Importacao } from "../hooks/use-importacao";
import { AreaDeEnvio } from "./area-de-envio";
import { LotesRecentes } from "./lotes-recentes";
import { PainelDoLote } from "./painel-do-lote";

function EnvioEmAndamento({ envio }: { envio: Extract<Importacao, { fase: "enviando" }> }) {
  const percentual = envio.bytesTotais
    ? Math.min(100, Math.round((envio.bytesEnviados / envio.bytesTotais) * 100))
    : 0;
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">
        Enviando {envio.arquivos.toLocaleString("pt-BR")}{" "}
        {envio.arquivos === 1 ? "arquivo" : "arquivos"}
      </h2>
      <label htmlFor="andamento-do-envio" className="text-texto-suave">
        {formatarTamanho(envio.bytesEnviados)} de {formatarTamanho(envio.bytesTotais)} ·{" "}
        {percentual}%
      </label>
      <progress
        id="andamento-do-envio"
        max={envio.bytesTotais}
        value={envio.bytesEnviados}
        className="h-3 w-full accent-primaria"
      />
      <p className="text-sm text-texto-fraco">Não feche esta tela até o envio terminar.</p>
    </div>
  );
}

export function ImportarNotas() {
  const eu = useEu();
  const { importacao, loteId, iniciar, reiniciar, abrirLote } = useImportacao();
  const podeImportar = eu.data?.papel === "dono" || eu.data?.papel === "analista";

  return (
    <>
      <CabecalhoDePagina
        titulo="Importar notas"
        descricao="Envie o ZIP ou os XMLs do mês. Pode misturar clientes: o Conforma separa as notas pelo CNPJ do emitente e ignora as repetidas."
      />

      <div className="flex flex-wrap items-start gap-4">
        <div className="flex min-w-0 flex-[3_1_560px] flex-col gap-4">
          {importacao.fase === "enviando" ? (
            <Bloco aria-label="Envio em andamento" role="status">
              <EnvioEmAndamento envio={importacao} />
            </Bloco>
          ) : importacao.fase === "falhou" ? (
            <Bloco aria-label="Falha no envio" className="flex flex-col gap-4">
              <Aviso tom="erro" titulo="O envio não terminou">
                {importacao.mensagem}
              </Aviso>
              <div>
                <Botao variante="secundario" onClick={reiniciar}>
                  Começar de novo
                </Botao>
              </div>
            </Bloco>
          ) : loteId ? (
            <Bloco aria-label="Lote" aria-live="polite">
              <PainelDoLote id={loteId} aoEnviarOutro={reiniciar} />
            </Bloco>
          ) : podeImportar ? (
            <AreaDeEnvio aoEscolher={(arquivos) => void iniciar(arquivos)} />
          ) : (
            eu.data && (
              <Aviso>
                Com acesso só de leitura você acompanha os lotes, mas não envia notas. Peça a quem é
                dono do escritório para mudar o seu acesso.
              </Aviso>
            )
          )}

          <p className="rounded-bloco bg-primaria-clara px-4 py-3.5 text-sm text-primaria-texto">
            O XML fica guardado só pelo prazo definido em Conexões (90 dias, se ninguém mudou) e
            depois é apagado; a nota lida e as pendências continuam. O XML não sai da infraestrutura
            do Conforma.
          </p>
        </div>

        <div className="flex min-w-0 flex-[2_1_320px] flex-col gap-4">
          <LotesRecentes aoAbrir={abrirLote} />
        </div>
      </div>
    </>
  );
}
