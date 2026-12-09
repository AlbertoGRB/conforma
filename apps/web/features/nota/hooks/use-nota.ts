import { useMutation, useQuery } from "@tanstack/react-query";
import { buscarDadosDaNota, pedirXmlDaNota, registrarCpfExibido } from "../api/nota";
import { CHAVES_DA_NOTA } from "../model/rotulos";

export function useDadosDaNota(id: string) {
  return useQuery({
    queryKey: CHAVES_DA_NOTA.dados(id),
    queryFn: ({ signal }) => buscarDadosDaNota(id, signal),
    retry: false,
  });
}

export function useBaixarXml(notaId: string) {
  return useMutation({
    mutationFn: async () => {
      const { url } = await pedirXmlDaNota(notaId);
      const ancora = document.createElement("a");
      ancora.href = url;
      ancora.download = "";
      ancora.rel = "noopener";
      document.body.append(ancora);
      ancora.click();
      ancora.remove();
    },
  });
}

export function useRegistrarCpfExibido(notaId: string) {
  return useMutation({ mutationFn: () => registrarCpfExibido(notaId) });
}
