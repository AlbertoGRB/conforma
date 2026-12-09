import type { Metadata } from "next";
import { HistoricoDeEnvios } from "@/features/whatsapp";

export const metadata: Metadata = { title: "Conexões · Histórico de envios" };

export default function PaginaHistoricoDeEnvios() {
  return <HistoricoDeEnvios />;
}
