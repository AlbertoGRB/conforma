import type { Metadata } from "next";
import { NovoCliente } from "@/features/clientes";

export const metadata: Metadata = { title: "Novo cliente" };

export default function PaginaNovoCliente() {
  return <NovoCliente />;
}
