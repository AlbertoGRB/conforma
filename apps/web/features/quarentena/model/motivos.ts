import {
  MOTIVOS_LIBERAVEIS,
  type MotivoQuarentena,
  type OrigemLote,
} from "@/shared/contratos/v1-entrada";

export const ROTULO_DO_MOTIVO: Record<MotivoQuarentena, string> = {
  assinatura_invalida: "Assinatura inválida",
  assinatura_ausente: "Sem assinatura",
  cnpj_fora_da_carteira: "CNPJ fora da carteira",
  cnpj_de_outro_cliente: "CNPJ de outro cliente",
  nao_e_nota: "Não é nota",
  fora_do_leiaute: "Fora do leiaute",
  arquivo_grande: "Arquivo grande",
};

export const EXPLICACAO_DO_MOTIVO: Record<MotivoQuarentena, string> = {
  assinatura_invalida:
    "A assinatura digital não confere com o conteúdo. O arquivo pode ter sido alterado depois de emitido.",
  assinatura_ausente: "O XML veio sem assinatura digital, e por esta porta só entra nota assinada.",
  cnpj_fora_da_carteira:
    "O emitente não é cliente do escritório. Ao liberar, o Conforma cadastra o cliente.",
  cnpj_de_outro_cliente:
    "A nota é de outro CNPJ, diferente do cliente dono do link de envio. Ao liberar, ela vai para o cliente certo.",
  nao_e_nota: "O arquivo não é uma nota fiscal. Só dá para descartar.",
  fora_do_leiaute:
    "O XML não está em um leiaute que o Conforma lê, ou tem partes não aceitas. Só dá para descartar.",
  arquivo_grande: "O arquivo passou do tamanho aceito. Só dá para descartar.",
};

export const ROTULO_DA_ORIGEM: Record<OrigemLote, string> = {
  upload: "Importação",
  email: "E-mail de entrada",
  link: "Link de envio",
};

export function podeLiberar(motivo: MotivoQuarentena): boolean {
  return (MOTIVOS_LIBERAVEIS as readonly string[]).includes(motivo);
}

export const CHAVES_DA_QUARENTENA = {
  todas: ["quarentena"] as const,
  lista: (motivo: MotivoQuarentena | undefined, pagina: number) =>
    ["quarentena", "lista", motivo ?? "todos", pagina] as const,
};
