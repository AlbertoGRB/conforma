import type { Metadata } from "next";
import { EquipeDoEscritorio } from "@/features/equipe";

export const metadata: Metadata = { title: "Configurações · Equipe" };

export default function PaginaConfiguracoesDaEquipe() {
  return <EquipeDoEscritorio />;
}
