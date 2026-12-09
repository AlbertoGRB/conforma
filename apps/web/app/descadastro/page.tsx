import type { Metadata } from "next";
import { TelaDoDescadastro } from "@/features/resumo";
import { MolduraDeAcesso } from "@/shared/ui/moldura-de-acesso";

export const metadata: Metadata = { title: "Parar de receber o resumo", robots: { index: false } };

export default async function PaginaDoDescadastro({ searchParams }: PageProps<"/descadastro">) {
  const { token } = await searchParams;
  return (
    <MolduraDeAcesso
      titulo="Resumo da manhã"
      subtitulo="Confirme para parar de receber o resumo por e-mail."
    >
      <TelaDoDescadastro token={typeof token === "string" ? token : null} />
    </MolduraDeAcesso>
  );
}
