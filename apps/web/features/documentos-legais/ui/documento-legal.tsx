import { Fragment } from "react";
import { Aviso } from "@/shared/ui/aviso";
import {
  AVISO_DE_RASCUNHO,
  DOCUMENTOS_LEGAIS,
  PADRAO_DE_LACUNA,
  VERSAO_LEGAL,
} from "../model/catalogo";
import type { Bloco, DocumentoLegal } from "../model/tipos";

/** Texto com as lacunas `[[PREENCHER: ...]]` em destaque, sem HTML solto. */
function Texto({ children }: { children: string }) {
  const lacunas = children.match(PADRAO_DE_LACUNA) ?? [];
  const pedacos = children.split(PADRAO_DE_LACUNA);
  return (
    <>
      {pedacos.map((pedaco, i) => (
        <Fragment key={i}>
          {pedaco}
          {lacunas[i] && (
            <mark className="rounded-campo bg-atencao-fundo px-1 text-atencao">{lacunas[i]}</mark>
          )}
        </Fragment>
      ))}
    </>
  );
}

function BlocoDoDocumento({ bloco }: { bloco: Bloco }) {
  switch (bloco.tipo) {
    case "paragrafo":
      return (
        <p>
          <Texto>{bloco.texto}</Texto>
        </p>
      );
    case "subtitulo":
      return (
        <h3 className="mt-2 text-base font-semibold">
          <Texto>{bloco.texto}</Texto>
        </h3>
      );
    case "lista":
      return (
        <ul className="ml-5 flex list-disc flex-col gap-1.5">
          {bloco.itens.map((item) => (
            <li key={item}>
              <Texto>{item}</Texto>
            </li>
          ))}
        </ul>
      );
    case "tabela":
      return (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <caption className="pb-2 text-left font-semibold">{bloco.legenda}</caption>
            <thead>
              <tr>
                {bloco.colunas.map((coluna) => (
                  <th key={coluna} scope="col" className="border-b border-borda px-3 py-2">
                    {coluna}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bloco.linhas.map((linha) => (
                <tr key={linha.join("|")}>
                  {linha.map((celula, i) => (
                    <td key={i} className="border-b border-linha px-3 py-2 align-top">
                      <Texto>{celula}</Texto>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

const OUTROS: { slug: DocumentoLegal["slug"]; href: string }[] = [
  { slug: "termos", href: "/termos" },
  { slug: "privacidade", href: "/privacidade" },
  { slug: "dpa", href: "/dpa" },
];

/** Página pública de um documento legal: aviso de rascunho, versão, índice com âncoras e seções. */
export function DocumentoLegalPagina({ documento }: { documento: DocumentoLegal }) {
  return (
    <div className="min-h-screen bg-fundo px-5 py-10 sm:px-10">
      <main className="mx-auto flex max-w-3xl flex-col gap-6 rounded-cartao border border-borda bg-superficie p-6 sm:p-10">
        <Aviso tom="atencao">
          <strong>{AVISO_DE_RASCUNHO}</strong>
        </Aviso>
        <header className="flex flex-col gap-2">
          <h1 className="text-[30px] leading-tight font-semibold">{documento.titulo}</h1>
          <p className="text-texto-suave">{documento.resumo}</p>
          <p className="text-sm text-texto-fraco">Versão {VERSAO_LEGAL}</p>
        </header>

        <nav aria-label="Índice">
          <h2 className="mb-2 text-lg font-semibold">Índice</h2>
          <ol className="flex list-none flex-col gap-1">
            {documento.secoes.map((secao) => (
              <li key={secao.id}>
                <a href={`#${secao.id}`}>{secao.titulo}</a>
              </li>
            ))}
          </ol>
        </nav>

        {documento.secoes.map((secao) => (
          <section key={secao.id} aria-labelledby={secao.id} className="flex flex-col gap-3">
            <h2 id={secao.id} className="scroll-mt-6 text-xl font-semibold">
              {secao.titulo}
            </h2>
            {secao.blocos.map((bloco, i) => (
              <BlocoDoDocumento key={i} bloco={bloco} />
            ))}
          </section>
        ))}

        <nav aria-label="Outros documentos" className="border-t border-borda pt-4">
          <ul className="flex flex-wrap gap-x-5 gap-y-1">
            {OUTROS.filter((o) => o.slug !== documento.slug).map((o) => (
              <li key={o.slug}>
                <a href={o.href}>{DOCUMENTOS_LEGAIS[o.slug].titulo}</a>
              </li>
            ))}
          </ul>
        </nav>
      </main>
    </div>
  );
}
