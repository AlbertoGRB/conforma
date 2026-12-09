import { redigirComGuardas as redigir } from "@conforma/ia/redacao";
import type {
  Marcador,
  PedidoDeTexto,
  TextoRedigido,
  ValorMarcador,
} from "@conforma/dominio/redacao";
import { dependenciasDaIa } from "./ia/dependencias";

/**
 * Redige um texto com a IA, com todas as guardas e o texto de reserva (regra em `@conforma/ia/redacao`,
 * a mesma que o worker usa); aqui só entram as dependências do web.
 */
export async function redigirComGuardas(
  pedido: PedidoDeTexto,
  valores: Record<Marcador, ValorMarcador>,
  escritorioId: string,
): Promise<TextoRedigido> {
  return redigir(await dependenciasDaIa(), pedido, valores, escritorioId);
}
