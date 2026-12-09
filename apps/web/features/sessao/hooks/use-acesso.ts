import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CHAVES } from "@/shared/lib/chaves-de-consulta";
import { criarConta, entrar, pedirNovaSenha, sair, trocarSenha } from "../api/sessao";

export function useEntrar() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: entrar,
    onSuccess: (eu) => cliente.setQueryData(CHAVES.eu, eu),
  });
}

export function useSair() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: sair,
    // Some tudo da memória: o próximo login não pode ver dado do escritório anterior.
    onSettled: () => cliente.clear(),
  });
}

export function useCriarConta() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: criarConta,
    // Sem confirmação por e-mail a pessoa já entrou: o Eu guardado como "sem sessão" ficou velho.
    onSuccess: ({ confirmarEmail }) => {
      if (!confirmarEmail) void cliente.invalidateQueries({ queryKey: CHAVES.eu });
    },
  });
}

export function usePedirNovaSenha() {
  return useMutation({ mutationFn: pedirNovaSenha });
}

export function useTrocarSenha() {
  return useMutation({ mutationFn: trocarSenha });
}
