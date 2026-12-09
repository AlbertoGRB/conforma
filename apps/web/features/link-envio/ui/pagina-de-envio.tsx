"use client";

import { useId, useState, type DragEvent, type ReactNode } from "react";
import { TAMANHO_MAXIMO_DO_ENVIO_PELO_LINK } from "@/shared/contratos/v1-entrada";
import { ErroDeApi, mensagemParaPessoa } from "@/shared/lib/chamar-api";
import { formatarData } from "@/shared/lib/formatacao";
import { formatarTamanho } from "@/shared/lib/tamanho-de-arquivo";
import { Botao, classeDoBotao } from "@/shared/ui/botao";
import { Carregando } from "@/shared/ui/estados";
import { Avatar } from "@/shared/ui/marca";
import { Turnstile } from "@/shared/ui/turnstile";
import { useEnviarPeloLink, usePaginaDeEnvio } from "../hooks/use-envio-publico";
import { juntarArquivos, problemaDoEnvio } from "../model/envio";

function Moldura({ cabecalho, children }: { cabecalho?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-fundo text-[16px] leading-relaxed">
      <header className="bg-info text-white">
        <div className="mx-auto flex max-w-170 items-center gap-3 px-4 py-4.5">
          {cabecalho ?? <span className="text-lg font-semibold">Envio de notas</span>}
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-170 flex-1 flex-col gap-5 px-4 pt-8 pb-12">
        {children}
      </main>
      <footer className="px-4 pt-4 pb-7 text-center text-[13px] text-texto-fraco">
        Enviado com Conforma
      </footer>
    </div>
  );
}

export function PaginaDeEnvio({ token }: { token: string }) {
  const pagina = usePaginaDeEnvio(token);
  const enviar = useEnviarPeloLink(token);
  const idDoCampo = useId();

  const [arquivos, setArquivos] = useState<File[]>([]);
  const [tokenTurnstile, setTokenTurnstile] = useState<string | null>(null);
  // Cada token do Turnstile vale uma vez: depois de um envio, o widget volta do zero.
  const [rodadaDaVerificacao, setRodadaDaVerificacao] = useState(0);
  const [arrastando, setArrastando] = useState(false);
  const [recebidos, setRecebidos] = useState<number | null>(null);
  const [indisponivel, setIndisponivel] = useState(false);

  if (pagina.isPending) {
    return (
      <Moldura>
        <Carregando texto="Abrindo o link…" />
      </Moldura>
    );
  }

  const semLink =
    indisponivel ||
    (pagina.isError && !(pagina.error instanceof ErroDeApi && pagina.error.codigo === "REDE"));
  if (semLink) {
    return (
      <Moldura>
        <section className="flex flex-col gap-2 rounded-cartao border border-borda bg-superficie p-6">
          <h1 className="text-[26px] leading-tight font-semibold">Este link não está disponível</h1>
          <p className="text-texto-suave">
            Ele pode ter vencido ou sido cancelado. Peça um link novo a quem mandou este.
          </p>
        </section>
      </Moldura>
    );
  }
  if (pagina.isError) {
    return (
      <Moldura>
        <div role="alert" className="flex flex-col items-start gap-3">
          <p className="font-semibold text-erro">{mensagemParaPessoa(pagina.error)}</p>
          <Botao variante="secundario" onClick={() => pagina.refetch()}>
            Tentar de novo
          </Botao>
        </div>
      </Moldura>
    );
  }

  const { escritorio, validoAte } = pagina.data;
  const problema = arquivos.length > 0 ? problemaDoEnvio(arquivos) : null;
  const total = arquivos.reduce((soma, a) => soma + a.size, 0);
  const podeEnviar = arquivos.length > 0 && !problema && Boolean(tokenTurnstile);

  function escolher(lista: FileList | null) {
    // Copia já: o campo zera o valor logo depois e, no Chrome, isso esvazia a mesma lista.
    const escolhidos = lista ? Array.from(lista) : [];
    if (escolhidos.length > 0) setArquivos((atuais) => juntarArquivos(atuais, escolhidos));
  }

  function aoSoltar(evento: DragEvent) {
    evento.preventDefault();
    setArrastando(false);
    escolher(evento.dataTransfer.files);
  }

  function aoEnviar() {
    if (!podeEnviar || !tokenTurnstile) return;
    enviar.mutate(
      { tokenTurnstile, arquivos },
      {
        onSuccess: (r) => {
          setRecebidos(r.recebidos);
          setArquivos([]);
        },
        onError: (erro) => {
          if (erro instanceof ErroDeApi && erro.codigo === "NAO_ENCONTRADO") setIndisponivel(true);
        },
        onSettled: () => {
          setTokenTurnstile(null);
          setRodadaDaVerificacao((r) => r + 1);
        },
      },
    );
  }

  const cabecalho = (
    <>
      {escritorio.logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={escritorio.logoUrl}
          alt=""
          className="size-10 rounded-bloco bg-white object-contain"
        />
      ) : (
        <Avatar nome={escritorio.nome} quadrado tamanho={40} claro />
      )}
      <span className="text-lg font-semibold">{escritorio.nome}</span>
    </>
  );

  return (
    <Moldura cabecalho={cabecalho}>
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[28px] leading-tight font-semibold">Envie as suas notas fiscais</h1>
        <p className="text-texto-suave">
          {escritorio.nome} pediu as suas notas do mês. Mande aqui, leva menos de um minuto.
        </p>
      </div>

      {recebidos !== null ? (
        <section
          role="status"
          className="flex flex-col gap-3 rounded-cartao border border-sucesso/40 bg-superficie p-6"
        >
          <h2 className="text-[22px] font-semibold text-sucesso">
            Recebemos {recebidos.toLocaleString("pt-BR")} {recebidos === 1 ? "arquivo" : "arquivos"}
          </h2>
          <p className="text-texto-suave">
            Pronto, não precisa fazer mais nada. Se algo precisar de ajuste, {escritorio.nome} fala
            com você.
          </p>
          <div>
            <Botao variante="secundario" onClick={() => setRecebidos(null)}>
              Mandar mais arquivos
            </Botao>
          </div>
        </section>
      ) : (
        <>
          <section
            aria-labelledby="titulo-do-envio"
            onDragOver={(e) => {
              e.preventDefault();
              setArrastando(true);
            }}
            onDragLeave={() => setArrastando(false)}
            onDrop={aoSoltar}
            className={`flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed px-5 py-9 text-center ${
              arrastando ? "border-info bg-info-fundo" : "border-borda-campo bg-superficie"
            }`}
          >
            <h2 id="titulo-do-envio" className="text-lg font-semibold">
              Arraste aqui o .zip ou os XML das notas
            </h2>
            <p className="text-sm text-texto-suave">
              Pode mandar tudo junto, até {formatarTamanho(TAMANHO_MAXIMO_DO_ENVIO_PELO_LINK)}.
            </p>
            <input
              id={idDoCampo}
              type="file"
              multiple
              accept=".zip,.xml,application/zip,text/xml,application/xml"
              className="peer sr-only"
              onChange={(e) => {
                escolher(e.target.files);
                e.target.value = "";
              }}
            />
            <label
              htmlFor={idDoCampo}
              className={`${classeDoBotao("primario", "min-h-14 bg-info px-7 text-lg hover:bg-info")} peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-info`}
            >
              Escolher arquivos
            </label>
          </section>

          {arquivos.length > 0 && (
            <section aria-labelledby="titulo-da-lista" className="flex flex-col gap-2">
              <h2 id="titulo-da-lista" className="font-semibold">
                {arquivos.length.toLocaleString("pt-BR")}{" "}
                {arquivos.length === 1 ? "arquivo escolhido" : "arquivos escolhidos"} ·{" "}
                {formatarTamanho(total)}
              </h2>
              <ul className="rounded-bloco border border-borda bg-superficie">
                {arquivos.map((a, i) => (
                  <li
                    key={`${a.name}-${a.size}-${a.lastModified}`}
                    className="flex items-center justify-between gap-3 border-b border-linha px-4 py-2 last:border-b-0"
                  >
                    <span className="min-w-0 break-all">
                      {a.name}{" "}
                      <span className="text-sm text-texto-fraco">({formatarTamanho(a.size)})</span>
                    </span>
                    <Botao
                      variante="texto"
                      aria-label={`Tirar ${a.name} da lista`}
                      onClick={() => setArquivos((atuais) => atuais.filter((_, j) => j !== i))}
                    >
                      Tirar
                    </Botao>
                  </li>
                ))}
              </ul>
              {problema && (
                <p role="alert" className="font-semibold text-erro">
                  {problema}
                </p>
              )}

              <div className="mt-2 flex flex-col items-start gap-4">
                <Turnstile key={rodadaDaVerificacao} aoMudar={setTokenTurnstile} />
                <Botao
                  className="min-h-14 w-full bg-info px-7 text-lg hover:bg-info sm:w-auto"
                  disabled={!podeEnviar}
                  carregando={enviar.isPending}
                  onClick={aoEnviar}
                >
                  {enviar.isPending ? "Enviando…" : "Enviar as notas"}
                </Botao>
                {enviar.isError && !indisponivel && (
                  <p role="alert" className="font-semibold text-erro">
                    {mensagemParaPessoa(enviar.error)}
                  </p>
                )}
              </div>
            </section>
          )}

          <details className="rounded-bloco border border-borda bg-superficie px-4">
            <summary className="flex min-h-12 cursor-pointer items-center font-semibold">
              Onde eu acho os XML?
            </summary>
            <p className="pb-4 text-texto-suave">
              No sistema que emite as suas notas, procure por &quot;Exportar XML&quot; ou
              &quot;Enviar XML ao contador&quot; e escolha o mês. Se tiver dúvida, fale com{" "}
              {escritorio.nome}.
            </p>
          </details>
        </>
      )}

      <p className="rounded-bloco bg-info-fundo px-4.5 py-4 text-sm text-info">
        Este link só serve para enviar arquivos e vale até {formatarData(validoAte)}. Ninguém vê
        notas por aqui. Os arquivos vão direto para {escritorio.nome}, que cuida dos seus dados.
      </p>
    </Moldura>
  );
}
