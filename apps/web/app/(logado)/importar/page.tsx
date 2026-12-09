import type { Metadata } from "next";
import { ImportarNotas } from "@/features/importar";

export const metadata: Metadata = { title: "Importar notas" };

export default function PaginaImportar() {
  return <ImportarNotas />;
}
