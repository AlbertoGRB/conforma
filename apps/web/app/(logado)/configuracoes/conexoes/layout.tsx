import { NavegacaoEmAbas } from "@/shared/ui/navegacao-em-abas";

// Cada aba é de uma spec: e-mail e quarentena (003), WhatsApp e histórico (016), IA (017).
export default function LayoutDeConexoes({ children }: LayoutProps<"/configuracoes/conexoes">) {
  return (
    <>
      <NavegacaoEmAbas
        rotulo="Conexões"
        itens={[
          { href: "/configuracoes/conexoes/email", rotulo: "E-mail de entrada" },
          { href: "/configuracoes/conexoes/quarentena", rotulo: "Quarentena" },
          { href: "/configuracoes/conexoes/whatsapp", rotulo: "WhatsApp de avisos" },
          { href: "/configuracoes/conexoes/historico", rotulo: "Histórico de envios" },
          { href: "/configuracoes/conexoes/ia", rotulo: "IA" },
        ]}
      />
      {children}
    </>
  );
}
