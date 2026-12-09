import type { Metadata } from "next";
import { Suspense } from "react";
import { TelaDePendencias } from "@/features/pendencias";
import { Carregando } from "@/shared/ui/estados";

export const metadata: Metadata = { title: "Pendências" };

export default function PaginaPendencias() {
  return (
    <Suspense fallback={<Carregando texto="Carregando as pendências…" />}>
      <TelaDePendencias />
    </Suspense>
  );
}
