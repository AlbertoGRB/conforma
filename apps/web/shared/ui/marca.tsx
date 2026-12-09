import { iniciais } from "@/shared/lib/formatacao";

export function LogoConforma({
  tamanho = 28,
  escuro = true,
}: {
  tamanho?: number;
  escuro?: boolean;
}) {
  return (
    <span className={`flex items-center gap-2.5 ${escuro ? "text-white" : "text-primaria"}`}>
      <svg
        width={tamanho}
        height={tamanho}
        viewBox="0 0 24 24"
        fill="none"
        stroke={escuro ? "var(--color-destaque)" : "currentColor"}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <path d="m8 12.5 2.8 2.8L16.5 9" />
      </svg>
      <span className="text-xl font-semibold tracking-tight">Conforma</span>
    </span>
  );
}

/** Círculo ou quadrado com as iniciais; vale também como "logo" do escritório sem imagem. */
export function Avatar({
  nome,
  cor,
  quadrado = false,
  tamanho = 36,
  claro = false,
}: {
  nome: string;
  cor?: string | null | undefined;
  quadrado?: boolean;
  tamanho?: number;
  /** Fundo claro (o verde-água do menu): letra escura para manter o contraste. */
  claro?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center font-bold ${
        claro ? "text-menu" : "text-white"
      } ${quadrado ? "rounded-bloco" : "rounded-full"}`}
      style={{
        width: tamanho,
        height: tamanho,
        background: cor ?? "var(--color-primaria)",
        fontSize: Math.round(tamanho * 0.38),
      }}
    >
      {iniciais(nome)}
    </span>
  );
}

export function Selo({
  tom,
  children,
}: {
  tom: "neutro" | "sucesso" | "atencao" | "info";
  children: React.ReactNode;
}) {
  const tons = {
    neutro: "bg-fundo text-texto-suave border-borda",
    sucesso: "bg-sucesso-fundo text-sucesso border-sucesso/30",
    atencao: "bg-atencao-fundo text-atencao border-atencao/30",
    info: "bg-info-fundo text-info border-info/30",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-sm font-semibold ${tons[tom]}`}
    >
      {children}
    </span>
  );
}
