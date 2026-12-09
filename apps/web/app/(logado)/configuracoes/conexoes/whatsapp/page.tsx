import type { Metadata } from "next";
import { ConexaoWhatsapp } from "@/features/whatsapp";

export const metadata: Metadata = { title: "Conexões · WhatsApp de avisos" };

export default function PaginaConexaoWhatsapp() {
  return <ConexaoWhatsapp />;
}
