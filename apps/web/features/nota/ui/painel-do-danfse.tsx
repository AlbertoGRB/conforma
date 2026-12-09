"use client";

import type { Papel } from "@/shared/contratos/v1";
import type { DadosDaNota } from "@/shared/contratos/v1-aviso";
import { criarGeradorDeDanfse, type GeradorDeDanfse } from "@/shared/danfse";
import { formatarData } from "@/shared/lib/formatacao";
import { Botao, classeDoBotao } from "@/shared/ui/botao";
import { Bloco } from "@/shared/ui/cabecalho-de-pagina";
import { useDanfse } from "../hooks/use-danfse";

function Nota({ children }: { children: React.ReactNode }) {
  return (
    <Bloco aria-labelledby="titulo-danfse" className="flex flex-col gap-2">
      <h2 id="titulo-danfse" className="text-xl font-semibold">
        DANFSe
      </h2>
      <p className="text-texto-suave">{children}</p>
    </Bloco>
  );
}

export function PainelDoDanfse({
  notaId,
  danfse,
  papel,
  criarGerador = criarGeradorDeDanfse,
}: {
  notaId: string;
  danfse: DadosDaNota["danfse"];
  papel: Papel | null | undefined;
  criarGerador?: () => GeradorDeDanfse;
}) {
  const d = useDanfse(notaId, danfse.situacao, criarGerador);

  if (danfse.motivo === "nao_e_nfse") {
    return <Nota>O Conforma gera o DANFSe da NFS-e; para esta nota, baixe o XML</Nota>;
  }
  if (danfse.motivo === "xml_apagado") {
    return (
      <Nota>
        {danfse.xmlApagadoEm
          ? `O arquivo XML foi apagado em ${formatarData(danfse.xmlApagadoEm)}, pela retenção do escritório. Sem o arquivo, não dá para gerar o DANFSe.`
          : "O arquivo XML foi apagado pela retenção do escritório. Sem o arquivo, não dá para gerar o DANFSe."}
      </Nota>
    );
  }
  if (papel === "leitura") {
    return <Nota>Seu acesso não inclui baixar o XML, então o DANFSe não está disponível.</Nota>;
  }
  if (!danfse.disponivel) return <Nota>O DANFSe não está disponível para esta nota.</Nota>;

  const podeVerCpf = papel === "dono" || papel === "analista";
  const gerando = d.estado === "gerando";

  return (
    <Bloco aria-labelledby="titulo-danfse" className="flex flex-col gap-4">
      <h2 id="titulo-danfse" className="text-xl font-semibold">
        DANFSe
      </h2>
      {d.estado !== "pronto" && (
        <div className="flex flex-col items-start gap-2">
          <p className="text-texto-suave">
            O PDF é montado neste aparelho, a partir do XML. O gerador (cerca de 7 MiB) só é baixado
            agora, quando você pede. O CPF sai mascarado.
          </p>
          <Botao variante="secundario" carregando={gerando} onClick={() => d.abrir()}>
            {d.estado === "erro" ? "Tentar de novo" : "Abrir o DANFSe"}
          </Botao>
        </div>
      )}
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
          <div className="flex flex-wrap items-center gap-2.5">
            <a href={d.urlDoPdf} download="danfse.pdf" className={classeDoBotao("primario")}>
              Baixar PDF
            </a>
            {podeVerCpf && d.temCpf && (
              <Botao
                variante="secundario"
                carregando={gerando}
                onClick={() => (d.cpfVisivel ? d.ocultarCpf() : d.mostrarCpf())}
              >
                {d.cpfVisivel ? "Ocultar CPF" : "Mostrar CPF"}
              </Botao>
            )}
          </div>
          {d.cpfVisivel && (
            <p className="text-sm text-atencao">
              O CPF está visível neste PDF. Mostrar o CPF fica registrado na trilha do escritório.
            </p>
          )}
          <iframe
            title="DANFSe da nota"
            src={d.urlDoPdf}
            className="h-[720px] w-full rounded-campo border border-borda"
          />
        </>
      )}
    </Bloco>
  );
}
