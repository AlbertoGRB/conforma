import type { Metadata } from "next";
import { ConexaoEmail } from "@/features/conexoes/email";

export const metadata: Metadata = { title: "Conexões · E-mail de entrada" };

export default function PaginaConexaoEmail() {
  return <ConexaoEmail />;
}
