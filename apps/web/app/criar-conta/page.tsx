import type { Metadata } from "next";
import Link from "next/link";
import { FormularioCriarConta } from "@/features/sessao";
import { MolduraDeAcesso } from "@/shared/ui/moldura-de-acesso";

export const metadata: Metadata = { title: "Criar conta" };

export default function PaginaCriarConta() {
  return (
    <MolduraDeAcesso
      titulo="Criar conta"
      subtitulo="Leva um minuto. Depois você cadastra o escritório."
    >
      <FormularioCriarConta />
      <p className="text-center text-texto-suave">
        Já tem conta? <Link href="/entrar">Entrar</Link>
      </p>
    </MolduraDeAcesso>
  );
}
