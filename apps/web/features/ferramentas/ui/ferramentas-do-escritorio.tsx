import { CabecalhoDePagina } from "@/shared/ui/cabecalho-de-pagina";
import { ConsultaDeClassificacao } from "./consulta-de-classificacao";
import { DanfseNoNavegador } from "./danfse-no-navegador";

/** As mesmas ferramentas da página pública, dentro do sistema: com o menu e sem o convite para o teste grátis. */
export function FerramentasDoEscritorio() {
  return (
    <>
      <CabecalhoDePagina
        titulo="Ferramentas"
        descricao="Veja o DANFSe de uma NFS-e e consulte a classificação tributária de um item."
      />
      <DanfseNoNavegador />
      <ConsultaDeClassificacao />
    </>
  );
}
