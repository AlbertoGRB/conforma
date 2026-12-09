import type { Metadata } from "next";
import { Suspense } from "react";
import { TelaDoPainel } from "@/features/painel";
import { Carregando } from "@/shared/ui/estados";

export const metadata: Metadata = { title: "Painel" };

export default function PaginaPainel() {
  return (
    <Suspense fallback={<Carregando texto="Carregando o painel…" />}>
      <TelaDoPainel />
    </Suspense>
  );
}
