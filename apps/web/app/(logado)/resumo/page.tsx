import type { Metadata } from "next";
import { TelaDoResumo } from "@/features/resumo";

export const metadata: Metadata = { title: "Resumo de hoje" };

export default function PaginaDoResumo() {
  return <TelaDoResumo />;
}
