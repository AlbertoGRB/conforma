import { FaixaDaConta } from "@/features/plano";
import { GuardaDeSessao } from "@/features/sessao";

export default function LayoutDaAreaLogada({ children }: LayoutProps<"/">) {
  return (
    <GuardaDeSessao modo="area">
      <FaixaDaConta />
      {children}
    </GuardaDeSessao>
  );
}
