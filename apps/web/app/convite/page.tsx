import type { Metadata } from "next";
import { AceitarConvite } from "@/features/equipe";
import { MolduraDeAcesso } from "@/shared/ui/moldura-de-acesso";

export const metadata: Metadata = { title: "Convite para a equipe" };

export default async function PaginaConvite({ searchParams }: PageProps<"/convite">) {
  const { token } = await searchParams;
  return (
    <MolduraDeAcesso
      titulo="Convite para a equipe"
      subtitulo="Alguém convidou você para trabalhar no Conforma."
    >
      <AceitarConvite token={typeof token === "string" ? token : undefined} />
    </MolduraDeAcesso>
  );
}
