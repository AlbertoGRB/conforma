import type { Metadata } from "next";
import { DOCUMENTOS_LEGAIS, DocumentoLegalPagina } from "@/features/documentos-legais";

export const metadata: Metadata = { title: DOCUMENTOS_LEGAIS.termos.titulo };

export default function Pagina() {
  return <DocumentoLegalPagina documento={DOCUMENTOS_LEGAIS.termos} />;
}
