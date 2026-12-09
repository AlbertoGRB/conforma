"use client";

import { usePathname } from "next/navigation";
import { useEu } from "@/features/sessao";
import { Aviso } from "@/shared/ui/aviso";
import { LinkBotao } from "@/shared/ui/botao";
import { usePainelDoPlano } from "../hooks/use-plano";
import { faixaDaConta } from "../model/plano";

const PAGINA_DO_PLANO = "/configuracoes/plano";

/**
 * A faixa no topo da área logada: dias do teste, atraso, conta suspensa ou só leitura.
 * Se o plano não carregar, não mostra nada: a faixa nunca deve atrapalhar a tela.
 */
export function FaixaDaConta() {
  const caminho = usePathname();
  const eu = useEu();
  const painel = usePainelDoPlano();

  if (!painel.data) return null;
  const faixa = faixaDaConta(painel.data.conta, new Date());
  if (!faixa) return null;

  const souDono = eu.data?.papel === "dono";
  const jaNaPagina = caminho.startsWith(PAGINA_DO_PLANO);

  return (
    <Aviso tom={faixa.tom} titulo={faixa.titulo}>
      <p>{faixa.texto}</p>
      {souDono ? (
        !jaNaPagina && (
          <div className="mt-3">
            <LinkBotao
              href={PAGINA_DO_PLANO}
              variante={faixa.tom === "info" ? "primario" : "secundario"}
            >
              {faixa.acao === "pagar" ? "Pagar a fatura" : "Escolher um plano"}
            </LinkBotao>
          </div>
        )
      ) : (
        <p className="mt-2 font-semibold">Peça a quem é dono do escritório para resolver.</p>
      )}
    </Aviso>
  );
}
