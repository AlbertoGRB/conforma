import { redirect } from "next/navigation";

// O proxy manda quem não tem sessão para /entrar; quem tem, começa pelo painel.
export default function PaginaInicial() {
  redirect("/painel");
}
