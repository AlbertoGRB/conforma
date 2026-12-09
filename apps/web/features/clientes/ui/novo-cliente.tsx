"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEu } from "@/features/sessao";
import { Bloco, CabecalhoDePagina } from "@/shared/ui/cabecalho-de-pagina";
import { Carregando, SemPermissao } from "@/shared/ui/estados";
import { FormularioCliente } from "./formulario-cliente";

export function NovoCliente() {
  const roteador = useRouter();
  const eu = useEu();

  return (
    <>
      <nav aria-label="Caminho" className="text-sm text-texto-suave">
        <Link href="/clientes" className="underline underline-offset-2">
          Clientes
        </Link>{" "}
        <span aria-hidden="true">›</span> Novo cliente
      </nav>
      <CabecalhoDePagina
        titulo="Novo cliente"
        descricao="Digite o CNPJ e o resto vem preenchido. Se a consulta não funcionar, dá para preencher à mão."
      />
      {eu.isPending ? (
        <Carregando />
      ) : eu.data?.papel === "leitura" ? (
        <SemPermissao texto="O seu acesso é só de leitura. Peça a quem é dono para liberar o cadastro." />
      ) : (
        <Bloco className="max-w-3xl">
          <FormularioCliente aoSalvar={(cliente) => roteador.push(`/clientes/${cliente.id}`)} />
        </Bloco>
      )}
    </>
  );
}
