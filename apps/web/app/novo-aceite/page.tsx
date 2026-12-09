import type { Metadata } from "next";
import { NovoAceite } from "@/features/escritorio";
import { GuardaDeSessao } from "@/features/sessao";

export const metadata: Metadata = { title: "Documentos novos" };

export default async function PaginaNovoAceite({ searchParams }: PageProps<"/novo-aceite">) {
  const { proximo } = await searchParams;
  return (
    <GuardaDeSessao modo="aceite">
      <NovoAceite proximo={typeof proximo === "string" ? proximo : undefined} />
    </GuardaDeSessao>
  );
}
