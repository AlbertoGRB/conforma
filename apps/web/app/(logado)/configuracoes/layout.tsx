import { NavegacaoEmAbas } from "@/shared/ui/navegacao-em-abas";

export default function LayoutDeConfiguracoes({ children }: LayoutProps<"/configuracoes">) {
  return (
    <>
      <h1 className="text-[30px] leading-tight font-semibold">Configurações</h1>
      <NavegacaoEmAbas
        rotulo="Configurações"
        itens={[
          { href: "/configuracoes/escritorio", rotulo: "Escritório" },
          { href: "/configuracoes/equipe", rotulo: "Equipe" },
          { href: "/configuracoes/conexoes", rotulo: "Conexões" },
          { href: "/configuracoes/resumo", rotulo: "Resumo" },
          { href: "/configuracoes/plano", rotulo: "Plano" },
        ]}
      />
      {children}
    </>
  );
}
