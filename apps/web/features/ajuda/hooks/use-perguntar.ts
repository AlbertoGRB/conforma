import { useMutation } from "@tanstack/react-query";
import { perguntar } from "../api/ajuda";

/** Pergunta ao assistente. Nada fica em cache: a pergunta vive só na conversa aberta. */
export function usePerguntar() {
  return useMutation({ mutationFn: perguntar });
}
