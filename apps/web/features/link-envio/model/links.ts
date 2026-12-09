import type { LinkEnvio } from "@/shared/contratos/v1-entrada";

export const CHAVES_DOS_LINKS = {
  doCliente: (clienteId: string) => ["links-envio", clienteId] as const,
};

export const ROTULO_DA_SITUACAO_DO_LINK: Record<LinkEnvio["situacao"], string> = {
  ativo: "Ativo",
  vencido: "Vencido",
  revogado: "Revogado",
};

export const TOM_DA_SITUACAO_DO_LINK: Record<
  LinkEnvio["situacao"],
  "sucesso" | "atencao" | "neutro"
> = {
  ativo: "sucesso",
  vencido: "neutro",
  revogado: "atencao",
};
