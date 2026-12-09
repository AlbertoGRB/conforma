"use client";

import { useId, useState, type DragEvent } from "react";
import { ARQUIVOS_POR_LOTE, TAMANHO_MAXIMO_DO_LOTE } from "@/shared/contratos/v1-entrada";
import { classeDoBotao } from "@/shared/ui/botao";
import { formatarTamanho } from "@/shared/lib/tamanho-de-arquivo";
import { conferirSelecao, type ArquivoEscolhido } from "../model/arquivos";

export function AreaDeEnvio({
  aoEscolher,
}: {
  aoEscolher: (arquivos: ArquivoEscolhido[]) => void;
}) {
  const idDoCampo = useId();
  const [arrastando, setArrastando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  function receber(lista: FileList | null) {
    const selecao = conferirSelecao(lista ? Array.from(lista) : []);
    if (!selecao.ok) {
      setErro(selecao.erro);
      return;
    }
    setErro(null);
    aoEscolher(selecao.aceitos);
  }

  function aoSoltar(evento: DragEvent) {
    evento.preventDefault();
    setArrastando(false);
    receber(evento.dataTransfer.files);
  }

  return (
    <section
      aria-labelledby="titulo-da-area"
      onDragOver={(e) => {
        e.preventDefault();
        setArrastando(true);
      }}
      onDragLeave={() => setArrastando(false)}
      onDrop={aoSoltar}
      className={`flex flex-col items-center gap-3.5 rounded-2xl border-2 border-dashed px-6 py-12 text-center ${
        arrastando ? "border-primaria bg-primaria-clara" : "border-primaria-borda bg-superficie"
      }`}
    >
      <svg
        width="44"
        height="44"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="text-primaria"
      >
        <path d="M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.2" />
        <path d="M12 12v9" />
        <path d="m16 16-4-4-4 4" />
      </svg>
      <h2 id="titulo-da-area" className="text-xl font-semibold">
        Arraste o ZIP ou os XMLs aqui
      </h2>
      <p className="max-w-xl text-texto-suave">
        NF-e (modelo 55), NFC-e (65) e NFS-e do padrão nacional · até{" "}
        {formatarTamanho(TAMANHO_MAXIMO_DO_LOTE)} e {ARQUIVOS_POR_LOTE} arquivos por envio
      </p>

      <input
        id={idDoCampo}
        type="file"
        multiple
        accept=".zip,.xml,application/zip,text/xml,application/xml"
        className="peer sr-only"
        onChange={(e) => {
          receber(e.target.files);
          e.target.value = "";
        }}
      />
      <label
        htmlFor={idDoCampo}
        className={`${classeDoBotao("primario", "min-h-12 px-5.5")} peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primaria`}
      >
        Selecionar arquivos
      </label>

      {erro && (
        <p role="alert" className="max-w-xl font-semibold text-erro">
          {erro}
        </p>
      )}
    </section>
  );
}
