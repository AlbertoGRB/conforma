import type { Metadata } from "next";
import { PaginaDeFerramentas } from "@/features/ferramentas";

export const metadata: Metadata = {
  title: "Ferramentas grátis",
  description:
    "Veja o DANFSe de uma NFS-e no navegador e consulte a classificação tributária (cClassTrib, CST, NCM e NBS), sem cadastro.",
};

export default function Pagina() {
  return <PaginaDeFerramentas />;
}
