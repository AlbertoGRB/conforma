import type { Metadata } from "next";
import { TelaDoPlano } from "@/features/plano";

export const metadata: Metadata = { title: "Plano" };

export default function PaginaDoPlano() {
  return <TelaDoPlano />;
}
