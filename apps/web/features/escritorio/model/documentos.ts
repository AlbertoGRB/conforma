import type { DOCUMENTOS_DE_ACEITE } from "@/shared/contratos/v1";

export type Documento = (typeof DOCUMENTOS_DE_ACEITE)[number];

/**
 * O contrato exige a versão de cada documento no aceite, mas não diz de onde ela vem.
 * Enquanto a API não publica a versão vigente, a tela manda a data da última revisão.
 */
export const VERSAO_DOS_DOCUMENTOS = "2026-11-24";

export const NOME_DO_DOCUMENTO: Record<Documento, string> = {
  termos: "Termos de uso",
  privacidade: "Política de privacidade",
  dpa: "Acordo de tratamento de dados (DPA)",
};

export const ENDERECO_DO_DOCUMENTO: Record<Documento, string> = {
  termos: "/termos",
  privacidade: "/privacidade",
  dpa: "/dpa",
};

export const CORES_DA_MARCA = [
  { hex: "#1D3A6E", nome: "Azul-marinho" },
  { hex: "#0E4D5C", nome: "Petróleo" },
  { hex: "#5B2A86", nome: "Roxo" },
  { hex: "#8A3B12", nome: "Terracota" },
  { hex: "#2F5D3A", nome: "Verde" },
] as const;

export const TAMANHO_MAXIMO_DO_LOGO = 1024 * 1024;
export const TIPOS_DO_LOGO = ["image/png", "image/jpeg", "image/svg+xml"];

export function problemaDoLogo(arquivo: File): string | undefined {
  if (!TIPOS_DO_LOGO.includes(arquivo.type)) return "Use uma imagem PNG, JPG ou SVG.";
  if (arquivo.size > TAMANHO_MAXIMO_DO_LOGO) return "O logo precisa ter até 1 MB.";
  return undefined;
}
