import type { Metadata } from "next";
import { FormularioNovaSenha } from "@/features/sessao";
import { MolduraDeAcesso } from "@/shared/ui/moldura-de-acesso";

export const metadata: Metadata = { title: "Nova senha" };

export default function PaginaNovaSenha() {
  return (
    <MolduraDeAcesso
      titulo="Crie uma senha nova"
      subtitulo="O link do e-mail vale por pouco tempo. Se ele vencer, peça outro em Esqueci a senha."
    >
      <FormularioNovaSenha />
    </MolduraDeAcesso>
  );
}
