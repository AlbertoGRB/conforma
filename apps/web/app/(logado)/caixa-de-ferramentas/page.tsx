import type { Metadata } from "next";
import { FerramentasDoEscritorio } from "@/features/ferramentas";

export const metadata: Metadata = { title: "Ferramentas" };

export default function PaginaFerramentas() {
  return <FerramentasDoEscritorio />;
}
