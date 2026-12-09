import type { Metadata } from "next";
import { Suspense } from "react";
import { PaginaDeRelatorios } from "@/features/relatorio";
import { Carregando } from "@/shared/ui/estados";

export const metadata: Metadata = { title: "Relatórios" };

export default function PaginaRelatorios() {
  return (
    <Suspense fallback={<Carregando texto="Carregando os relatórios…" />}>
      <PaginaDeRelatorios />
    </Suspense>
  );
}
