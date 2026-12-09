// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GeradorDeDanfse } from "./criar-gerador";
import { mensagemDoErroDoGerador, usePdfDoDanfse } from "./usar-pdf-do-danfse";
import { XmlGrandeDemais } from "./tamanho-do-xml";

let proximaUrl = 0;
beforeEach(() => {
  proximaUrl = 0;
  URL.createObjectURL = vi.fn(() => `blob:http://localhost/pdf-${(proximaUrl += 1)}`);
  URL.revokeObjectURL = vi.fn();
});

function geradorFalso() {
  const gerar = vi.fn(async () => new Uint8Array([0x25, 0x50]));
  const encerrar = vi.fn();
  const criar = vi.fn((): GeradorDeDanfse => ({ gerar, encerrar }));
  return { gerar, encerrar, criar };
}

describe("usePdfDoDanfse", () => {
  it("só cria o gerador quando o primeiro PDF é pedido e o reaproveita depois", async () => {
    const { criar, gerar } = geradorFalso();
    const { result } = renderHook(() => usePdfDoDanfse("valida", criar));
    expect(criar).not.toHaveBeenCalled();
    await act(() => result.current.gerarPdf("<a/>"));
    await act(() => result.current.gerarPdf("<b/>"));
    expect(criar).toHaveBeenCalledTimes(1);
    expect(gerar).toHaveBeenNthCalledWith(1, "<a/>", "valida");
    expect(gerar).toHaveBeenNthCalledWith(2, "<b/>", "valida");
  });

  it("entrega uma URL blob: e solta a anterior quando troca", async () => {
    const { criar } = geradorFalso();
    const { result } = renderHook(() => usePdfDoDanfse("valida", criar));
    await act(() => result.current.gerarPdf("<a/>"));
    expect(result.current.urlDoPdf).toBe("blob:http://localhost/pdf-1");
    await act(() => result.current.gerarPdf("<b/>"));
    expect(result.current.urlDoPdf).toBe("blob:http://localhost/pdf-2");
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:http://localhost/pdf-1");
  });

  it("ao sair da tela encerra o gerador e solta a URL", async () => {
    const { criar, encerrar } = geradorFalso();
    const { result, unmount } = renderHook(() => usePdfDoDanfse("valida", criar));
    await act(() => result.current.gerarPdf("<a/>"));
    unmount();
    expect(encerrar).toHaveBeenCalled();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:http://localhost/pdf-1");
  });

  it("descartar solta a URL e volta ao começo", async () => {
    const { criar } = geradorFalso();
    const { result } = renderHook(() => usePdfDoDanfse("valida", criar));
    await act(() => result.current.gerarPdf("<a/>"));
    act(() => result.current.descartar());
    expect(result.current.urlDoPdf).toBeNull();
    expect(result.current.temPdf()).toBe(false);
  });
});

describe("mensagemDoErroDoGerador", () => {
  it("usa a mensagem do gerador, do tamanho e da máscara, que são nossas", () => {
    expect(mensagemDoErroDoGerador(new XmlGrandeDemais())).toContain("5 MiB");
    expect(mensagemDoErroDoGerador(new Error("XML inválido"))).toBe("XML inválido");
  });

  it("erro de rede ou de tipo vira mensagem genérica, sem trecho do XML", () => {
    expect(mensagemDoErroDoGerador(new TypeError("Cannot read <CPF>123"))).toBe(
      "Não deu para gerar o DANFSe. Tente de novo.",
    );
    expect(mensagemDoErroDoGerador("texto solto")).toBe(
      "Não deu para gerar o DANFSe. Tente de novo.",
    );
  });
});
