import { useCallback, useEffect, useRef, useState } from "react";
import { criarGeradorDeDanfse, type GeradorDeDanfse } from "./criar-gerador";
import type { SituacaoParaOGerador } from "./protocolo";
import { XmlGrandeDemais } from "./tamanho-do-xml";

const MENSAGEM_GENERICA = "Não deu para gerar o DANFSe. Tente de novo.";

/** As mensagens do gerador, do tamanho e da máscara são nossas e não carregam trecho do XML. */
export function mensagemDoErroDoGerador(erro: unknown): string {
  if (erro instanceof XmlGrandeDemais) return erro.message;
  if (erro instanceof Error && !(erro instanceof TypeError)) return erro.message;
  return MENSAGEM_GENERICA;
}

/**
 * Cuida do Worker do gerador e da URL `blob:` do PDF: cria o gerador só no primeiro pedido, solta a
 * URL anterior a cada troca e encerra tudo quando a tela sai. Quem usa decide de onde vem o XML.
 */
export function usePdfDoDanfse(
  situacao: SituacaoParaOGerador,
  criarGerador: () => GeradorDeDanfse = criarGeradorDeDanfse,
) {
  const [urlDoPdf, setUrlDoPdf] = useState<string | null>(null);
  const gerador = useRef<GeradorDeDanfse | null>(null);
  const urlAtual = useRef<string | null>(null);

  useEffect(
    () => () => {
      gerador.current?.encerrar();
      gerador.current = null;
      if (urlAtual.current) URL.revokeObjectURL(urlAtual.current);
      urlAtual.current = null;
    },
    [],
  );

  const gerarPdf = useCallback(
    async (xml: string) => {
      gerador.current ??= criarGerador();
      const pdf = await gerador.current.gerar(xml, situacao);
      const url = URL.createObjectURL(new Blob([pdf as BlobPart], { type: "application/pdf" }));
      if (urlAtual.current) URL.revokeObjectURL(urlAtual.current);
      urlAtual.current = url;
      setUrlDoPdf(url);
    },
    [criarGerador, situacao],
  );

  const descartar = useCallback(() => {
    if (urlAtual.current) URL.revokeObjectURL(urlAtual.current);
    urlAtual.current = null;
    setUrlDoPdf(null);
  }, []);

  const temPdf = useCallback(() => urlAtual.current !== null, []);

  return { urlDoPdf, gerarPdf, descartar, temPdf };
}
