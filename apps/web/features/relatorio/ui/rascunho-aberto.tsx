"use client";

import { useState } from "react";
import type { RelatorioDetalhe } from "@/shared/contratos/v1-relatorio";
import { Botao } from "@/shared/ui/botao";
import { Bloco } from "@/shared/ui/cabecalho-de-pagina";
import { CampoAreaDeTexto, CampoMarcacao } from "@/shared/ui/campo";
import { Carregando, EstadoErro } from "@/shared/ui/estados";
import {
  useApagarRelatorio,
  useBaixarPdf,
  useEditarRecado,
  useGerarRelatorio,
  useRelatorio,
} from "../hooks/use-relatorios";
import { FRASE_DA_FALHA, ROTULO_ORIGEM_DO_RECADO, mensagemDoRelatorio } from "../model/mensagens";
import { abrirDownload } from "./abrir-download";
import { PreviaDoRelatorio } from "./previa-do-relatorio";

const LIMITE_DO_RECADO = 1200;

function TextoDoEstado({ r }: { r: RelatorioDetalhe }) {
  if (r.situacao === "na_fila") return <>Na fila para gerar o PDF. Isto leva alguns instantes…</>;
  if (r.situacao === "gerando") return <>Gerando o PDF…</>;
  if (r.situacao === "pronto") return <>Pronto. O PDF está disponível para baixar.</>;
  if (r.situacao === "falhou") {
    return (
      <>
        A geração falhou
        {r.motivoFalha ? `: ${FRASE_DA_FALHA[r.motivoFalha]}` : "."} Para gerar de novo, crie outro
        rascunho.
      </>
    );
  }
  return <>Rascunho: confira a prévia, revise o recado e gere o PDF. Ele vale por 24 horas.</>;
}

export function RascunhoAberto({
  id,
  intervaloMs,
  aoFechar,
}: {
  id: string;
  intervaloMs?: number | undefined;
  aoFechar: () => void;
}) {
  const consulta = useRelatorio(id, intervaloMs);

  if (consulta.isPending) return <Carregando texto="Abrindo o relatório…" />;
  if (consulta.isError) {
    return (
      <EstadoErro
        mensagem={mensagemDoRelatorio(consulta.error)}
        aoTentarDeNovo={() => consulta.refetch()}
      />
    );
  }
  return <PainelDoRelatorio r={consulta.data} aoFechar={aoFechar} />;
}

function PainelDoRelatorio({ r, aoFechar }: { r: RelatorioDetalhe; aoFechar: () => void }) {
  const editar = useEditarRecado(r.id);
  const gerar = useGerarRelatorio(r.id);
  const baixar = useBaixarPdf();
  const apagar = useApagarRelatorio();

  const salvo = r.recado ?? "";
  const [texto, setTexto] = useState(salvo);
  const [revisado, setRevisado] = useState(false);
  const [confirmaDescarte, setConfirmaDescarte] = useState(false);

  const ehRascunho = r.situacao === "rascunho";
  const naoSalvo = texto !== salvo;

  return (
    <div className="flex flex-col gap-5">
      {/* Região viva: a mudança de estado (na fila, gerando, pronto, falhou) é anunciada. */}
      <div
        aria-live="polite"
        className="rounded-campo border border-borda bg-fundo px-4 py-3 font-semibold"
      >
        <TextoDoEstado r={r} />
      </div>

      <PreviaDoRelatorio dados={r.dados} />

      {ehRascunho && (
        <Bloco aria-label="Recado e geração" className="flex flex-col gap-4">
          <h2 className="text-lg font-semibold">Recado para o cliente</h2>
          <CampoAreaDeTexto
            rotulo={`Recado${r.recadoOrigem ? ` (${ROTULO_ORIGEM_DO_RECADO[r.recadoOrigem]})` : ""}`}
            dica={`${texto.length} de ${LIMITE_DO_RECADO} caracteres. Texto simples, sem CPF, e-mail nem telefone. Fica assinado pelo escritório.`}
            rows={5}
            maxLength={LIMITE_DO_RECADO}
            value={texto}
            erro={editar.isError ? mensagemDoRelatorio(editar.error) : undefined}
            onChange={(e) => setTexto(e.target.value)}
          />
          <div>
            <Botao
              variante="secundario"
              disabled={!naoSalvo}
              carregando={editar.isPending}
              onClick={() => editar.mutate(texto)}
            >
              {editar.isPending ? "Salvando…" : "Salvar recado"}
            </Botao>
          </div>

          <CampoMarcacao
            rotulo="Revisei o relatório e o recado"
            checked={revisado}
            onChange={(e) => setRevisado(e.target.checked)}
          />
          {naoSalvo && (
            <p role="status" className="text-sm text-texto-suave">
              Salve o recado antes de gerar o PDF.
            </p>
          )}
          {gerar.isError && (
            <p role="alert" className="font-semibold text-erro">
              {mensagemDoRelatorio(gerar.error)}
            </p>
          )}
          <div className="flex flex-wrap gap-2.5">
            <Botao
              disabled={!revisado || naoSalvo}
              carregando={gerar.isPending}
              onClick={() => gerar.mutate()}
            >
              {gerar.isPending ? "Enviando…" : "Gerar PDF"}
            </Botao>
            {confirmaDescarte ? (
              <>
                <Botao
                  variante="perigo"
                  carregando={apagar.isPending}
                  onClick={() => apagar.mutate(r.id, { onSuccess: aoFechar })}
                >
                  Confirmar: descartar rascunho
                </Botao>
                <Botao variante="texto" onClick={() => setConfirmaDescarte(false)}>
                  Cancelar
                </Botao>
              </>
            ) : (
              <Botao variante="texto" onClick={() => setConfirmaDescarte(true)}>
                Descartar rascunho
              </Botao>
            )}
          </div>
          {apagar.isError && (
            <p role="alert" className="font-semibold text-erro">
              {mensagemDoRelatorio(apagar.error)}
            </p>
          )}
        </Bloco>
      )}

      {!ehRascunho && (
        <div className="flex flex-wrap items-center gap-2.5">
          {r.situacao === "pronto" && (
            <Botao
              carregando={baixar.isPending}
              onClick={() => baixar.mutate(r.id, { onSuccess: (u) => abrirDownload(u.url) })}
            >
              Baixar o PDF
            </Botao>
          )}
          <Botao variante="secundario" onClick={aoFechar}>
            Fechar
          </Botao>
        </div>
      )}
      {baixar.isError && (
        <p role="alert" className="font-semibold text-erro">
          {mensagemDoRelatorio(baixar.error)}
        </p>
      )}
    </div>
  );
}
