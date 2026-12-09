import type { Metadata } from "next";
import { ConfiraSeuEmail } from "@/features/sessao";
import { MolduraDeAcesso } from "@/shared/ui/moldura-de-acesso";

export const metadata: Metadata = { title: "Confira seu e-mail" };

export default async function PaginaConfiraSeuEmail({
  searchParams,
}: PageProps<"/confira-seu-email">) {
  const { motivo } = await searchParams;
  return (
    <MolduraDeAcesso titulo="Confira seu e-mail">
      <ConfiraSeuEmail motivo={motivo === "senha" ? "senha" : "conta"} />
    </MolduraDeAcesso>
  );
}
