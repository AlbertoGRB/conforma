import type { Metadata } from "next";
import { ConexaoIa } from "@/features/conexoes/ia";

export const metadata: Metadata = { title: "Conexões · IA" };

export default function PaginaConexaoIa() {
  return <ConexaoIa />;
}
