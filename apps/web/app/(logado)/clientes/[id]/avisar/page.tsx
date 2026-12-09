import type { Metadata } from "next";
import { AvisarOCliente } from "@/features/aviso";

export const metadata: Metadata = { title: "Avisar o cliente" };

export default async function PaginaAvisar({
  params,
  searchParams,
}: PageProps<"/clientes/[id]/avisar">) {
  const { id } = await params;
  const busca = await searchParams;
  const lista = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []);
  return (
    <AvisarOCliente
      clienteId={id}
      causaIds={lista(busca.causaId)}
      notaId={lista(busca.notaId)[0]}
    />
  );
}
