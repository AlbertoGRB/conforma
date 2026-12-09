"use client";

import { useEffect, useState } from "react";
import { VALIDADES_DO_LINK_EM_DIAS, type LinkEnvioCriado } from "@/shared/contratos/v1-entrada";
import { mensagemParaPessoa } from "@/shared/lib/chamar-api";
import { formatarData } from "@/shared/lib/formatacao";
import { Aviso } from "@/shared/ui/aviso";
import { Botao } from "@/shared/ui/botao";
import { CampoSelecao, CampoTexto } from "@/shared/ui/campo";
import { Carregando, EstadoErro, EstadoVazio } from "@/shared/ui/estados";
import { Selo } from "@/shared/ui/marca";
import { Tabela, Td, Th } from "@/shared/ui/tabela";
import { useCriarLink, useLinks, useRevogarLink } from "../hooks/use-links";
import { ROTULO_DA_SITUACAO_DO_LINK, TOM_DA_SITUACAO_DO_LINK } from "../model/links";

type Validade = (typeof VALIDADES_DO_LINK_EM_DIAS)[number];

export function LinksDoCliente({
  clienteId,
  podeEditar,
}: {
  clienteId: string;
  podeEditar: boolean;
}) {
  const links = useLinks(clienteId);
  const criar = useCriarLink(clienteId);
  const revogar = useRevogarLink(clienteId);

  const [validade, setValidade] = useState<Validade>(10);
  const [criado, setCriado] = useState<LinkEnvioCriado | null>(null);
  const [copiado, setCopiado] = useState<"nada" | "copiado" | "falhou">("nada");
  const [revogando, setRevogando] = useState<string | null>(null);

  useEffect(() => {
    if (copiado !== "copiado") return;
    const espera = setTimeout(() => setCopiado("nada"), 3000);
    return () => clearTimeout(espera);
  }, [copiado]);

  if (links.isPending) return <Carregando texto="Carregando os links…" />;
  if (links.isError) {
    return (
      <EstadoErro
        mensagem={mensagemParaPessoa(links.error)}
        aoTentarDeNovo={() => links.refetch()}
      />
    );
  }

  const lista = links.data;
  const erroDaAcao = criar.isError ? criar.error : revogar.isError ? revogar.error : null;

  async function copiar(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopiado("copiado");
    } catch {
      setCopiado("falhou");
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">Link de envio</h2>
        <p className="text-texto-suave">
          Um link para o cliente mandar as notas do mês sem entrar no Conforma. O link só aceita
          arquivo, não mostra nota nenhuma e vence.
        </p>
      </div>

      {erroDaAcao && <Aviso tom="erro">{mensagemParaPessoa(erroDaAcao)}</Aviso>}

      {criado && (
        <Aviso tom="atencao" titulo="Link criado. Copie agora.">
          <p>
            Por segurança, este endereço aparece só desta vez. Depois que você sair desta aba, só dá
            para criar outro link.
          </p>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <div className="min-w-60 flex-1">
              <CampoTexto
                rotulo="Endereço do link"
                value={criado.url}
                readOnly
                onFocus={(e) => e.currentTarget.select()}
              />
            </div>
            <Botao onClick={() => void copiar(criado.url)}>
              {copiado === "copiado" ? "Copiado" : "Copiar"}
            </Botao>
            <Botao variante="secundario" onClick={() => setCriado(null)}>
              Já copiei
            </Botao>
          </div>
          <p role="status" className="mt-2">
            {copiado === "falhou" &&
              "Não deu para copiar. Selecione o endereço e copie com Ctrl+C."}
          </p>
        </Aviso>
      )}

      {podeEditar ? (
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            criar.mutate(validade, {
              onSuccess: (novo) => {
                setCriado(novo);
                setCopiado("nada");
              },
            });
          }}
        >
          <div className="min-w-48">
            <CampoSelecao
              rotulo="O link vale por"
              value={validade}
              onChange={(e) => setValidade(Number(e.target.value) as Validade)}
            >
              {VALIDADES_DO_LINK_EM_DIAS.map((dias) => (
                <option key={dias} value={dias}>
                  {dias} dias
                </option>
              ))}
            </CampoSelecao>
          </div>
          <Botao type="submit" carregando={criar.isPending}>
            Criar link
          </Botao>
        </form>
      ) : (
        <p className="text-sm text-texto-fraco">
          Com acesso só de leitura você vê os links, mas não cria nem revoga.
        </p>
      )}

      {lista.length === 0 ? (
        <EstadoVazio
          titulo="Este cliente ainda não tem link de envio"
          texto="Crie um link e mande ao cliente para ele enviar as notas do mês."
        />
      ) : (
        <Tabela legenda="Links de envio do cliente" larguraMinima={560}>
          <thead>
            <tr>
              <Th>Situação</Th>
              <Th>Criado em</Th>
              <Th>Validade</Th>
              {podeEditar && <Th>O que fazer</Th>}
            </tr>
          </thead>
          <tbody>
            {lista.map((link) => (
              <tr key={link.id}>
                <Td>
                  <Selo tom={TOM_DA_SITUACAO_DO_LINK[link.situacao]}>
                    {ROTULO_DA_SITUACAO_DO_LINK[link.situacao]}
                  </Selo>
                </Td>
                <Td>{formatarData(link.criadoEm)}</Td>
                <Td>
                  {link.situacao === "vencido" ? "Venceu em " : "Vale até "}
                  {formatarData(link.expiraEm)}
                </Td>
                {podeEditar && (
                  <Td>
                    {link.situacao !== "ativo" ? (
                      "—"
                    ) : revogando === link.id ? (
                      <div className="flex flex-col items-start gap-2">
                        <p className="text-sm font-semibold">
                          Revogar? O cliente não consegue mais enviar por ele.
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <Botao
                            variante="perigo"
                            carregando={revogar.isPending}
                            onClick={() =>
                              revogar.mutate(link.id, { onSuccess: () => setRevogando(null) })
                            }
                          >
                            Sim, revogar
                          </Botao>
                          <Botao variante="secundario" onClick={() => setRevogando(null)}>
                            Não
                          </Botao>
                        </div>
                      </div>
                    ) : (
                      <Botao variante="secundario" onClick={() => setRevogando(link.id)}>
                        Revogar
                      </Botao>
                    )}
                  </Td>
                )}
              </tr>
            ))}
          </tbody>
        </Tabela>
      )}
    </div>
  );
}
