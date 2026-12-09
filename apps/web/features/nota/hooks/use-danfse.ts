import { useCallback, useEffect, useRef, useState } from "react";
import {
  conferirTamanhoDoXml,
  contarCpfNoXml,
  criarGeradorDeDanfse,
  mascararCpfDoXml,
  mensagemDoErroDoGerador,
  usePdfDoDanfse,
  type GeradorDeDanfse,
  type SituacaoParaOGerador,
} from "@/shared/danfse";
import { ErroDeApi, mensagemParaPessoa } from "@/shared/lib/chamar-api";
import { pedirXmlDaNota } from "../api/nota";
import { useRegistrarCpfExibido } from "./use-nota";

export type EstadoDoDanfse = "ocioso" | "gerando" | "pronto" | "erro";

function mensagemDoErro(erro: unknown): string {
  if (erro instanceof ErroDeApi) return mensagemParaPessoa(erro);
  return mensagemDoErroDoGerador(erro);
}

/**
 * Pede o XML, mascara o CPF no aparelho, gera o PDF num Worker e entrega uma URL `blob:`.
 * O XML original (com CPF) fica só na memória desta tela e some quando ela sai.
 */
export function useDanfse(
  notaId: string,
  situacao: SituacaoParaOGerador,
  criarGerador: () => GeradorDeDanfse = criarGeradorDeDanfse,
) {
  const [estado, setEstado] = useState<EstadoDoDanfse>("ocioso");
  const [erro, setErro] = useState<string | null>(null);
  const [cpfVisivel, setCpfVisivel] = useState(false);
  const [temCpf, setTemCpf] = useState(false);
  const xmlOriginal = useRef<string | null>(null);
  const pdf = usePdfDoDanfse(situacao, criarGerador);
  const { gerarPdf, temPdf, urlDoPdf } = pdf;
  const registrar = useRegistrarCpfExibido(notaId);

  useEffect(
    () => () => {
      xmlOriginal.current = null;
    },
    [],
  );

  const executar = useCallback(
    async (passo: () => Promise<void>) => {
      setEstado("gerando");
      setErro(null);
      try {
        await passo();
        setEstado("pronto");
      } catch (e) {
        setErro(mensagemDoErro(e));
        setEstado(temPdf() ? "pronto" : "erro");
      }
    },
    [temPdf],
  );

  const abrir = useCallback(
    () =>
      executar(async () => {
        const { url } = await pedirXmlDaNota(notaId);
        const resposta = await fetch(url, { credentials: "omit" });
        if (!resposta.ok) throw new Error("Não deu para baixar o XML da nota.");
        const xml = await resposta.text();
        conferirTamanhoDoXml(xml);
        const mascarado = mascararCpfDoXml(xml);
        xmlOriginal.current = xml;
        setTemCpf(contarCpfNoXml(xml) > 0);
        setCpfVisivel(false);
        await gerarPdf(mascarado);
      }),
    [executar, gerarPdf, notaId],
  );

  /** Grava a trilha primeiro; se ela falhar, o CPF não aparece. */
  const mostrarCpf = useCallback(
    () =>
      executar(async () => {
        const xml = xmlOriginal.current;
        if (!xml) throw new Error("Abra o DANFSe de novo para mostrar o CPF.");
        await registrar.mutateAsync();
        await gerarPdf(xml);
        setCpfVisivel(true);
      }),
    [executar, gerarPdf, registrar],
  );

  const ocultarCpf = useCallback(
    () =>
      executar(async () => {
        const xml = xmlOriginal.current;
        if (!xml) return;
        await gerarPdf(mascararCpfDoXml(xml));
        setCpfVisivel(false);
      }),
    [executar, gerarPdf],
  );

  return { estado, erro, urlDoPdf, cpfVisivel, temCpf, abrir, mostrarCpf, ocultarCpf };
}
