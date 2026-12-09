import type { Metadata } from "next";
import { ConfiguracoesDoEscritorio } from "@/features/escritorio";

export const metadata: Metadata = { title: "Configurações · Escritório" };

export default function PaginaConfiguracoesDoEscritorio() {
  return <ConfiguracoesDoEscritorio />;
}
