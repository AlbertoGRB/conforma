import Link from "next/link";
import { Aviso } from "@/shared/ui/aviso";

export type MotivoDaConferencia = "conta" | "senha";

const TEXTOS: Record<MotivoDaConferencia, { passo: string; aviso: string }> = {
  conta: {
    passo:
      "Mandamos um link para confirmar a sua conta. Abra o e-mail e clique no link para continuar.",
    aviso: "Se o e-mail não chegar em alguns minutos, olhe também a caixa de spam.",
  },
  senha: {
    passo:
      "Se esse e-mail tiver conta no Conforma, mandamos um link para criar uma senha nova. Abra o e-mail e clique no link.",
    aviso: "Por segurança, a resposta é a mesma para qualquer e-mail.",
  },
};

export function ConfiraSeuEmail({ motivo }: { motivo: MotivoDaConferencia }) {
  const texto = TEXTOS[motivo];
  return (
    <div className="flex flex-col gap-4">
      <p>{texto.passo}</p>
      <Aviso>{texto.aviso}</Aviso>
      <Link href="/entrar" className="font-semibold">
        Voltar para entrar
      </Link>
    </div>
  );
}
