import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import type { ReactElement } from "react";

export function renderizarComConsultas(tela: ReactElement) {
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 0 }, mutations: { retry: false } },
  });
  return {
    cliente,
    ...render(<QueryClientProvider client={cliente}>{tela}</QueryClientProvider>),
  };
}
