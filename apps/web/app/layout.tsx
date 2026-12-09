import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import { ProvedorDeConsultas } from "@/shared/lib/provedor-de-consultas";
import "./globals.css";

const plexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--fonte-plex-sans",
});
const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
  variable: "--fonte-plex-mono",
});

export const metadata: Metadata = {
  title: { default: "Conforma", template: "%s · Conforma" },
  description: "Conformidade fiscal para escritórios contábeis.",
};

// Página gerada na build nasce sem o nonce da CSP e os scripts seriam barrados.
export const dynamic = "force-dynamic";

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${plexSans.variable} ${plexMono.variable} h-full antialiased`}>
      <body className="min-h-full">
        <ProvedorDeConsultas>{children}</ProvedorDeConsultas>
      </body>
    </html>
  );
}
