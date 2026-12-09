import type { Metadata } from "next";
import { Suspense } from "react";
import { ListaDeClientes } from "@/features/clientes";
import { Carregando } from "@/shared/ui/estados";

export const metadata: Metadata = { title: "Clientes" };

export default function PaginaClientes() {
  return (
    <Suspense fallback={<Carregando texto="Carregando os clientes…" />}>
      <ListaDeClientes />
    </Suspense>
  );
}
