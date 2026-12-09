"use client";

import { criarGeradorDeDanfse, type GeradorDeDanfse } from "@/shared/danfse";
import { Bloco } from "@/shared/ui/cabecalho-de-pagina";
import { CampoMarcacao } from "@/shared/ui/campo";
import { classeDoBotao } from "@/shared/ui/botao";
import { useDanfseDoArquivo } from "../hooks/use-danfse-do-arquivo";

export function DanfseNoNavegador({
  criarGerador = criarGeradorDeDanfse,
}: {
  criarGerador?: () => GeradorDeDanfse;
}) {
  const d = useDanfseDoArquivo(criarGerador);
  const gerando = d.estado === "gerando";

  return (
    <Bloco aria-labelledby="titulo-danfse" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="titulo-danfse" className="text-xl font-semibold">
          DANFSe no navegador
        </h2>
        <p className="text-texto-suave">
          Escolha o XML de uma NFS-e e veja o DANFSe em PDF. O arquivo não sai do seu computador: o
          PDF é montado aqui, no navegador, com o gerador oficial da Receita (cerca de 7 MiB,
          baixado só quando você escolhe o arquivo).
        </p>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="xml-da-nfse" className="text-sm font-semibold">
          Escolha o XML da NFS-e
        </label>
        <input
          id="xml-da-nfse"
          type="file"
          accept=".xml,text/xml,application/xml"
          disabled={gerando}
          onChange={(e) => {
            const arquivo = e.target.files?.[0];
            if (arquivo) void d.escolher(arquivo);
          }}
          className="min-h-12 w-full rounded-campo border border-borda-campo bg-superficie px-3 py-2.5 text-texto file:mr-3 file:min-h-9 file:cursor-pointer file:rounded-campo file:border-0 file:bg-primaria-clara file:px-3 file:font-semibold file:text-primaria-texto disabled:bg-fundo"
        />
      </div>

      <p role="status" className="text-sm text-texto-suave">
        {gerando ? "Gerando o DANFSe…" : d.estado === "pronto" ? "DANFSe pronto." : ""}
      </p>
      {d.erro && (
        <p role="alert" className="font-semibold text-erro">
          {d.erro}
        </p>
      )}

      {d.urlDoPdf && (
        <>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
            <a href={d.urlDoPdf} download="danfse.pdf" className={classeDoBotao("primario")}>
              Baixar PDF
            </a>
            {d.temCpf && (
              <CampoMarcacao
                rotulo="Mostrar o CPF no PDF"
                checked={d.cpfVisivel}
                disabled={gerando}
                onChange={(e) => void d.mostrarCpf(e.target.checked)}
              />
            )}
          </div>
          {d.cpfVisivel && (
            <p className="text-sm text-atencao">
              O CPF está visível neste PDF. Ele só existe no seu computador; confira com quem vai
              receber o arquivo.
            </p>
          )}
          <iframe
            title="DANFSe do arquivo escolhido"
            src={d.urlDoPdf}
            className="h-[480px] w-full rounded-campo border border-borda sm:h-[720px]"
          />
        </>
      )}
    </Bloco>
  );
}
