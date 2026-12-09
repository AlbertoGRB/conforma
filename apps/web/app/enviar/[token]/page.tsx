import type { Metadata } from "next";
import { PaginaDeEnvio } from "@/features/link-envio";

// O token está na URL: não indexa e não vaza para outro site pelo cabeçalho Referer.
export const metadata: Metadata = {
  title: "Envio de notas",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function PaginaPublicaDeEnvio({ params }: PageProps<"/enviar/[token]">) {
  const { token } = await params;
  return <PaginaDeEnvio token={token} />;
}
