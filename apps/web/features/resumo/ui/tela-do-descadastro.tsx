"use client";

import Link from "next/link";
import { mensagemParaPessoa } from "@/shared/lib/chamar-api";
import { Aviso } from "@/shared/ui/aviso";
import { Botao } from "@/shared/ui/botao";
import { useDescadastrarDoResumo } from "../hooks/use-resumo";

/**
 * A página do link do e-mail. O token só é gasto no clique: um leitor de links que abre a página
 * antes da pessoa não consegue desligar o e-mail dela.
 */
export function TelaDoDescadastro({ token }: { token: string | null }) {
  const descadastrar = useDescadastrarDoResumo();

  if (!token) {
    return <Aviso tom="erro">Este link está incompleto. Use o link que veio no e-mail.</Aviso>;
  }
  if (descadastrar.isSuccess) {
    return descadastrar.data.descadastrado ? (
      <div className="flex flex-col gap-3">
        <Aviso tom="sucesso">Pronto, você não recebe mais o resumo da manhã por e-mail.</Aviso>
        <p>
          Mudou de ideia? Entre no Conforma e ligue de novo em{" "}
          <Link href="/configuracoes/resumo">Configurações › Resumo</Link>.
        </p>
      </div>
    ) : (
      <Aviso tom="atencao">
        Este link já foi usado ou venceu. Para mudar o que recebe, entre no Conforma e abra{" "}
        <Link href="/configuracoes/resumo">Configurações › Resumo</Link>.
      </Aviso>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      {descadastrar.isError && <Aviso tom="erro">{mensagemParaPessoa(descadastrar.error)}</Aviso>}
      <Botao
        carregando={descadastrar.isPending}
        onClick={() => descadastrar.mutate({ token })}
        className="min-h-12"
      >
        {descadastrar.isPending ? "Desligando…" : "Parar de receber o resumo por e-mail"}
      </Botao>
    </div>
  );
}
