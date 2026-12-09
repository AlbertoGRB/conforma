import type { Metadata } from "next";
import { PreferenciasDoResumo } from "@/features/resumo";

export const metadata: Metadata = { title: "Configurações · Resumo" };

export default function PaginaDasPreferenciasDoResumo() {
  return <PreferenciasDoResumo />;
}
