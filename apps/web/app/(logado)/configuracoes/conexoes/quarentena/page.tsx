import type { Metadata } from "next";
import { ListaDaQuarentena } from "@/features/quarentena";

export const metadata: Metadata = { title: "Conexões · Quarentena" };

export default function PaginaQuarentena() {
  return <ListaDaQuarentena />;
}
