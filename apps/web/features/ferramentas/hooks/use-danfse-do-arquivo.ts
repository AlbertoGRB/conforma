import { useCallback, useRef, useState } from "react";
import {
  TETO_DO_XML_EM_BYTES,
  XmlGrandeDemais,
  conferirTamanhoDoXml,
  contarCpfNoXml,
  criarGeradorDeDanfse,
  mascararCpfDoXml,
  mensagemDoErroDoGerador,
  usePdfDoDanfse,
  type GeradorDeDanfse,
} from "@/shared/danfse";

export type EstadoDoDanfseDoArquivo = "ocioso" | "gerando" | "pronto" | "erro";

const NAO_E_XML = "Esse arquivo não parece ser um XML de NFS-e. Escolha o arquivo XML da nota.";

/**
 * O DANFSe de um XML que a pessoa escolhe no próprio computador. Nada é enviado: o arquivo é lido
 * no navegador, o CPF é mascarado aqui e o PDF sai do gerador (WebAssembly) num Worker local.
 */
export function useDanfseDoArquivo(criarGerador: () => GeradorDeDanfse = criarGeradorDeDanfse) {
  const [estado, setEstado] = useState<EstadoDoDanfseDoArquivo>("ocioso");
  const [erro, setErro] = useState<string | null>(null);
  const [temCpf, setTemCpf] = useState(false);
  const [cpfVisivel, setCpfVisivel] = useState(false);
  const xml = useRef<string | null>(null);
  const { gerarPdf, descartar, temPdf, urlDoPdf } = usePdfDoDanfse("valida", criarGerador);

  const executar = useCallback(
    async (passo: () => Promise<void>) => {
      setEstado("gerando");
      setErro(null);
      try {
        await passo();
        setEstado("pronto");
      } catch (e) {
        setErro(mensagemDoErroDoGerador(e));
        setEstado(temPdf() ? "pronto" : "erro");
      }
    },
    [temPdf],
  );

  const escolher = useCallback(
    (arquivo: File) =>
      executar(async () => {
        xml.current = null;
        descartar();
        setTemCpf(false);
        setCpfVisivel(false);
        if (arquivo.size > TETO_DO_XML_EM_BYTES) throw new XmlGrandeDemais();
        const texto = await arquivo.text();
        conferirTamanhoDoXml(texto);
        let comCpf: boolean;
        try {
          comCpf = contarCpfNoXml(texto) > 0;
        } catch {
          throw new Error(NAO_E_XML);
        }
        xml.current = texto;
        setTemCpf(comCpf);
        await gerarPdf(mascararCpfDoXml(texto));
      }),
    [descartar, executar, gerarPdf],
  );

  const mostrarCpf = useCallback(
    (mostrar: boolean) =>
      executar(async () => {
        if (!xml.current) return;
        await gerarPdf(mostrar ? xml.current : mascararCpfDoXml(xml.current));
        setCpfVisivel(mostrar);
      }),
    [executar, gerarPdf],
  );

  return { estado, erro, urlDoPdf, temCpf, cpfVisivel, escolher, mostrarCpf };
}
