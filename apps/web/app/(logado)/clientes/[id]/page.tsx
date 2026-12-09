import type { Metadata } from "next";
import { DetalheDoCliente } from "@/features/clientes";

export const metadata: Metadata = { title: "Cliente" };

export default async function PaginaCliente({ params, searchParams }: PageProps<"/clientes/[id]">) {
  const { id } = await params;
  const { aba } = await searchParams;
  return <DetalheDoCliente id={id} abaInicial={typeof aba === "string" ? aba : undefined} />;
}
