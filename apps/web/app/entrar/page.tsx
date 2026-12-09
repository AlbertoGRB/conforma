import type { Metadata } from "next";
import Link from "next/link";
import { Aviso } from "@/shared/ui/aviso";
import { FormularioEntrar } from "@/features/sessao";
import { MolduraDeAcesso } from "@/shared/ui/moldura-de-acesso";

export const metadata: Metadata = { title: "Entrar" };

const AVISOS = {
  email_confirmado: { tom: "sucesso", texto: "E-mail confirmado. Agora é só entrar." },
  link_invalido: {
    tom: "atencao",
    texto: "Esse link venceu ou já foi usado. Peça um novo e-mail.",
  },
} as const;

export default async function PaginaEntrar({ searchParams }: PageProps<"/entrar">) {
  const { proximo, aviso } = await searchParams;
  const mensagem =
    typeof aviso === "string" && aviso in AVISOS ? AVISOS[aviso as keyof typeof AVISOS] : null;
  return (
    <MolduraDeAcesso titulo="Entrar" subtitulo="Use o e-mail do seu escritório.">
      {mensagem && <Aviso tom={mensagem.tom}>{mensagem.texto}</Aviso>}
      <FormularioEntrar proximo={typeof proximo === "string" ? proximo : undefined} />
      <p className="text-center text-texto-suave">
        Ainda não usa? <Link href="/criar-conta">Criar conta</Link>
      </p>
      <p className="text-[13px] text-texto-fraco">
        Ao entrar, você concorda com os{" "}
        <a href="/termos" target="_blank" rel="noopener noreferrer">
          Termos de uso
        </a>{" "}
        e a{" "}
        <a href="/privacidade" target="_blank" rel="noopener noreferrer">
          Política de privacidade
        </a>
        .
      </p>
    </MolduraDeAcesso>
  );
}
