"use client";

import Link from "next/link";
import { mensagemParaPessoa } from "@/shared/lib/chamar-api";
import { Aviso } from "@/shared/ui/aviso";
import { Bloco, CabecalhoDePagina } from "@/shared/ui/cabecalho-de-pagina";
import { Carregando, EstadoErro, EstadoVazio } from "@/shared/ui/estados";
import { useResumoDeHoje } from "../hooks/use-resumo";
import { diaPorExtenso } from "../model/resumo";

/**
 * O resumo de hoje: o texto que o Conforma escreveu para a pessoa de manhã (se já escreveu) e a
 * lista montada na hora, com o link de cada fila. Abrir esta tela nunca chama a IA.
 */
export function TelaDoResumo() {
  const resumo = useResumoDeHoje();

  if (resumo.isPending) return <Carregando texto="Carregando o resumo de hoje…" />;
  if (resumo.isError) {
    return (
      <EstadoErro
        mensagem={mensagemParaPessoa(resumo.error)}
        aoTentarDeNovo={() => void resumo.refetch()}
      />
    );
  }

  const { dia, lista, texto, vazio } = resumo.data;
  return (
    <>
      <CabecalhoDePagina
        titulo="Resumo de hoje"
        descricao={`O que mudou para você até a manhã de ${diaPorExtenso(dia)}.`}
        acoes={
          <Link href="/configuracoes/resumo" className="min-h-11 py-2.5">
            Escolher como receber
          </Link>
        }
      />

      {texto && (
        <Bloco aria-labelledby="titulo-do-texto" className="flex flex-col gap-3">
          <h2 id="titulo-do-texto" className="text-lg font-semibold">
            Bom dia
          </h2>
          <p className="whitespace-pre-line">{texto.texto}</p>
          {texto.origem === "reserva" && (
            <p className="text-sm text-texto-suave">
              Este texto saiu do modelo padrão do Conforma, sem a redação da IA.
            </p>
          )}
        </Bloco>
      )}

      {vazio ? (
        <Bloco>
          <EstadoVazio
            titulo="Está tudo em dia"
            texto="Nenhuma pendência nova, nota faltando ou aviso com falha para você hoje. Quando houver novidade, o resumo chega por e-mail às 7h30 nos dias úteis."
          />
        </Bloco>
      ) : (
        <Bloco aria-labelledby="titulo-da-lista" className="flex flex-col gap-3">
          <h2 id="titulo-da-lista" className="text-lg font-semibold">
            Para olhar primeiro
          </h2>
          <ul className="flex flex-col gap-2">
            {lista.map((item) => (
              <li key={item.href + item.rotulo}>
                <Link href={item.href} className="flex min-h-11 items-center">
                  {item.rotulo}
                </Link>
              </li>
            ))}
          </ul>
        </Bloco>
      )}

      {!texto && !vazio && (
        <Aviso tom="info">
          O texto do dia chega junto com o e-mail das 7h30. A lista acima já está atualizada agora.
        </Aviso>
      )}
    </>
  );
}
