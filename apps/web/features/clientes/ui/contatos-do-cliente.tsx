"use client";

import { useState } from "react";
import { mensagemParaPessoa } from "@/shared/lib/chamar-api";
import { formatarTelefone } from "@/shared/lib/formatacao";
import { Aviso } from "@/shared/ui/aviso";
import { Botao } from "@/shared/ui/botao";
import { Carregando, EstadoErro, EstadoVazio } from "@/shared/ui/estados";
import { Tabela, Td, Th } from "@/shared/ui/tabela";
import { useContatos, useExcluirContato } from "../hooks/use-contatos";
import { FormularioContato, ROTULO_CANAL } from "./formulario-contato";

export function ContatosDoCliente({
  clienteId,
  podeEditar,
}: {
  clienteId: string;
  podeEditar: boolean;
}) {
  const contatos = useContatos(clienteId);
  const excluir = useExcluirContato(clienteId);
  // "novo" abre o formulário vazio; um id abre a edição daquele contato.
  const [editando, setEditando] = useState<string | "novo" | null>(null);
  const [confirmando, setConfirmando] = useState<string | null>(null);

  if (contatos.isPending) return <Carregando texto="Carregando os contatos…" />;
  if (contatos.isError) {
    return (
      <EstadoErro
        mensagem={mensagemParaPessoa(contatos.error)}
        aoTentarDeNovo={() => contatos.refetch()}
      />
    );
  }

  const lista = contatos.data;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-texto-suave">
          Quem recebe os avisos deste cliente. O escritório é o responsável por estes dados.
        </p>
        {podeEditar && editando === null && (
          <Botao onClick={() => setEditando("novo")}>Adicionar contato</Botao>
        )}
      </div>

      {excluir.isError && <Aviso tom="erro">{mensagemParaPessoa(excluir.error)}</Aviso>}

      {editando === "novo" && (
        <FormularioContato
          clienteId={clienteId}
          aoSalvar={() => setEditando(null)}
          aoCancelar={() => setEditando(null)}
        />
      )}

      {lista.length === 0 && editando !== "novo" ? (
        <EstadoVazio
          titulo="Nenhum contato ainda"
          texto="Cadastre quem deve receber os avisos de conformidade deste cliente."
          acao={podeEditar && <Botao onClick={() => setEditando("novo")}>Adicionar contato</Botao>}
        />
      ) : (
        lista.length > 0 && (
          <Tabela legenda="Contatos do cliente" larguraMinima={760}>
            <thead>
              <tr>
                <Th>Contato</Th>
                <Th>Telefone</Th>
                <Th>E-mail</Th>
                <Th>Canal</Th>
                <Th>Avisos</Th>
                {podeEditar && (
                  <Th>
                    <span className="sr-only">Ações</span>
                  </Th>
                )}
              </tr>
            </thead>
            <tbody>
              {lista.map((c) =>
                editando === c.id ? (
                  <tr key={c.id}>
                    <td colSpan={podeEditar ? 6 : 5} className="py-3">
                      <FormularioContato
                        clienteId={clienteId}
                        contato={c}
                        aoSalvar={() => setEditando(null)}
                        aoCancelar={() => setEditando(null)}
                      />
                    </td>
                  </tr>
                ) : (
                  <tr key={c.id}>
                    <Td>
                      <span className="font-semibold">{c.nome}</span>
                      {c.cargo && <div className="text-sm text-texto-fraco">{c.cargo}</div>}
                    </Td>
                    <Td>{c.telefone ? formatarTelefone(c.telefone) : "—"}</Td>
                    <Td>{c.email ?? "—"}</Td>
                    <Td>{c.canalPreferido ? ROTULO_CANAL[c.canalPreferido] : "—"}</Td>
                    <Td>{c.recebeAvisos ? "Recebe" : "Não recebe"}</Td>
                    {podeEditar && (
                      <Td>
                        <div className="flex justify-end gap-2">
                          {confirmando === c.id ? (
                            <>
                              <Botao
                                variante="perigo"
                                carregando={excluir.isPending}
                                onClick={() =>
                                  excluir.mutate(c.id, { onSettled: () => setConfirmando(null) })
                                }
                              >
                                Sim, excluir
                              </Botao>
                              <Botao variante="secundario" onClick={() => setConfirmando(null)}>
                                Não
                              </Botao>
                            </>
                          ) : (
                            <>
                              <Botao
                                variante="secundario"
                                aria-label={`Editar ${c.nome}`}
                                onClick={() => setEditando(c.id)}
                              >
                                Editar
                              </Botao>
                              <Botao
                                variante="texto"
                                aria-label={`Excluir ${c.nome}`}
                                onClick={() => setConfirmando(c.id)}
                              >
                                Excluir
                              </Botao>
                            </>
                          )}
                        </div>
                      </Td>
                    )}
                  </tr>
                ),
              )}
            </tbody>
          </Tabela>
        )
      )}
    </div>
  );
}
