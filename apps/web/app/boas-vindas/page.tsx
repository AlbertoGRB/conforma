import type { Metadata } from "next";
import { BoasVindas } from "@/features/escritorio";
import { GuardaDeSessao } from "@/features/sessao";

export const metadata: Metadata = { title: "Boas-vindas" };

export default function PaginaBoasVindas() {
  return (
    <GuardaDeSessao modo="boas-vindas">
      <BoasVindas />
    </GuardaDeSessao>
  );
}
