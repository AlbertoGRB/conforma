import type { Metadata } from "next";
import Link from "next/link";
import { FormularioEsqueciSenha } from "@/features/sessao";
import { MolduraDeAcesso } from "@/shared/ui/moldura-de-acesso";

export const metadata: Metadata = { title: "Esqueci a senha" };

export default function PaginaEsqueciASenha() {
  return (
    <MolduraDeAcesso
      titulo="Esqueci a senha"
      subtitulo="Digite o seu e-mail e mandamos um link para criar uma senha nova."
    >
      <FormularioEsqueciSenha />
      <p className="text-center">
        <Link href="/entrar">Voltar para entrar</Link>
      </p>
    </MolduraDeAcesso>
  );
}
