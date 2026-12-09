"use client";

import { useState } from "react";
import {
  PAPEIS,
  type Convite,
  type ConviteEnviado,
  type Membro,
  type Papel,
} from "@/shared/contratos/v1";
import { mensagemParaPessoa } from "@/shared/lib/chamar-api";
import { formatarData } from "@/shared/lib/formatacao";
import { ROTULO_PAPEL } from "@/shared/lib/rotulos";
import { useEu } from "@/features/sessao";
import { Aviso } from "@/shared/ui/aviso";
import { Botao } from "@/shared/ui/botao";
import { Bloco } from "@/shared/ui/cabecalho-de-pagina";
import { Carregando, EstadoErro } from "@/shared/ui/estados";
import { Avatar, Selo } from "@/shared/ui/marca";
import { Tabela, Td, Th } from "@/shared/ui/tabela";
import {
  useCancelarConvite,
  useEquipe,
  useMudarPapel,
  useReenviarConvite,
  useRemoverMembro,
} from "../hooks/use-equipe";
import { FormularioConvite } from "./formulario-convite";
import { LinkDoConvite } from "./link-do-convite";

const SITUACAO_DO_CONVITE: Record<
  Convite["situacao"],
  { rotulo: string; tom: "info" | "sucesso" | "atencao" | "neutro" }
> = {
  pendente: { rotulo: "Aguardando", tom: "info" },
  aceito: { rotulo: "Aceito", tom: "sucesso" },
  cancelado: { rotulo: "Cancelado", tom: "neutro" },
  vencido: { rotulo: "Vencido", tom: "atencao" },
};

export function EquipeDoEscritorio() {
  const eu = useEu();
  const equipe = useEquipe();
  const mudarPapel = useMudarPapel();
  const remover = useRemoverMembro();
  const reenviar = useReenviarConvite();
  const cancelar = useCancelarConvite();

  const [convidando, setConvidando] = useState(false);
  const [confirmando, setConfirmando] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ tom: "sucesso" | "erro"; texto: string }>();
  const [paraCopiar, setParaCopiar] = useState<(ConviteEnviado & { link: string }) | null>(null);

  const souDono = eu.data?.papel === "dono";

  function executar<T>(
    acao: { mutate: (v: T, o: { onSuccess: () => void; onError: (e: unknown) => void }) => void },
    variaveis: T,
    sucesso: string,
  ) {
    setAviso(undefined);
    acao.mutate(variaveis, {
      onSuccess: () => setAviso({ tom: "sucesso", texto: sucesso }),
      onError: (erro) => setAviso({ tom: "erro", texto: mensagemParaPessoa(erro) }),
    });
  }

  /** Com o link na resposta (ambiente de teste), ele aparece para copiar; sem, só o aviso. */
  function mostrarEnvio(convite: ConviteEnviado, sucesso: string) {
    setAviso(undefined);
    setParaCopiar(null);
    if (convite.link) setParaCopiar({ ...convite, link: convite.link });
    else setAviso({ tom: "sucesso", texto: sucesso });
  }

  if (equipe.isPending) return <Carregando texto="Carregando a equipe…" />;
  if (equipe.isError) {
    return (
      <EstadoErro
        mensagem={mensagemParaPessoa(equipe.error)}
        aoTentarDeNovo={() => equipe.refetch()}
      />
    );
  }

  const { membros, convites } = equipe.data;
  const convitesAbertos = convites.filter(
    (c) => c.situacao === "pendente" || c.situacao === "vencido",
  );

  return (
    <div className="flex flex-col gap-5">
      {aviso && <Aviso tom={aviso.tom}>{aviso.texto}</Aviso>}
      {paraCopiar && <LinkDoConvite convite={paraCopiar} aoFechar={() => setParaCopiar(null)} />}

      <Bloco aria-labelledby="titulo-equipe" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="titulo-equipe" className="text-lg font-semibold">
            {membros.length === 1
              ? "1 pessoa no escritório"
              : `${membros.length} pessoas no escritório`}
          </h2>
          {souDono && !convidando && (
            <Botao onClick={() => setConvidando(true)}>Convidar pessoa</Botao>
          )}
        </div>

        {souDono && convidando && (
          <FormularioConvite
            aoCancelar={() => setConvidando(false)}
            aoConvidar={(convite) => {
              setConvidando(false);
              mostrarEnvio(convite, `Convite enviado para ${convite.email}.`);
            }}
          />
        )}

        <Tabela legenda="Pessoas do escritório">
          <thead>
            <tr>
              <Th>Pessoa</Th>
              <Th>Acesso</Th>
              <Th>Na equipe desde</Th>
              {souDono && (
                <Th>
                  <span className="sr-only">Ações</span>
                </Th>
              )}
            </tr>
          </thead>
          <tbody>
            {membros.map((m) => (
              <LinhaDeMembro
                key={m.usuarioId}
                membro={m}
                souEu={m.usuarioId === eu.data?.usuario.id}
                souDono={souDono}
                confirmando={confirmando === m.usuarioId}
                ocupado={mudarPapel.isPending || remover.isPending}
                aoMudarPapel={(papel) =>
                  executar(
                    mudarPapel,
                    { usuarioId: m.usuarioId, papel },
                    `Acesso de ${m.nome} alterado.`,
                  )
                }
                aoPedirRemocao={() => setConfirmando(m.usuarioId)}
                aoDesistir={() => setConfirmando(null)}
                aoConfirmarRemocao={() => {
                  setConfirmando(null);
                  executar(remover, m.usuarioId, `${m.nome} saiu da equipe.`);
                }}
              />
            ))}
          </tbody>
        </Tabela>
      </Bloco>

      <Bloco aria-labelledby="titulo-convites" className="flex flex-col gap-3">
        <h2 id="titulo-convites" className="text-lg font-semibold">
          Convites
        </h2>
        {convitesAbertos.length === 0 ? (
          <p className="text-texto-suave">Nenhum convite em aberto.</p>
        ) : (
          <Tabela legenda="Convites em aberto" larguraMinima={640}>
            <thead>
              <tr>
                <Th>E-mail</Th>
                <Th>Acesso</Th>
                <Th>Vale até</Th>
                <Th>Situação</Th>
                {souDono && (
                  <Th>
                    <span className="sr-only">Ações</span>
                  </Th>
                )}
              </tr>
            </thead>
            <tbody>
              {convitesAbertos.map((c) => (
                <tr key={c.id}>
                  <Td>{c.email}</Td>
                  <Td>{ROTULO_PAPEL[c.papel]}</Td>
                  <Td>{formatarData(c.expiraEm)}</Td>
                  <Td>
                    <Selo tom={SITUACAO_DO_CONVITE[c.situacao].tom}>
                      {SITUACAO_DO_CONVITE[c.situacao].rotulo}
                    </Selo>
                  </Td>
                  {souDono && (
                    <Td className="text-right">
                      <div className="flex justify-end gap-2">
                        <Botao
                          variante="secundario"
                          disabled={reenviar.isPending}
                          aria-label={`Reenviar convite para ${c.email}`}
                          onClick={() => {
                            setAviso(undefined);
                            reenviar.mutate(c.id, {
                              onSuccess: (convite) =>
                                mostrarEnvio(convite, `Convite reenviado para ${c.email}.`),
                              onError: (erro) =>
                                setAviso({ tom: "erro", texto: mensagemParaPessoa(erro) }),
                            });
                          }}
                        >
                          Reenviar
                        </Botao>
                        <Botao
                          variante="texto"
                          disabled={cancelar.isPending}
                          aria-label={`Cancelar convite de ${c.email}`}
                          onClick={() =>
                            executar(cancelar, c.id, `Convite de ${c.email} cancelado.`)
                          }
                        >
                          Cancelar
                        </Botao>
                      </div>
                    </Td>
                  )}
                </tr>
              ))}
            </tbody>
          </Tabela>
        )}
      </Bloco>
    </div>
  );
}

function LinhaDeMembro({
  membro,
  souEu,
  souDono,
  confirmando,
  ocupado,
  aoMudarPapel,
  aoPedirRemocao,
  aoDesistir,
  aoConfirmarRemocao,
}: {
  membro: Membro;
  souEu: boolean;
  souDono: boolean;
  confirmando: boolean;
  ocupado: boolean;
  aoMudarPapel: (papel: Papel) => void;
  aoPedirRemocao: () => void;
  aoDesistir: () => void;
  aoConfirmarRemocao: () => void;
}) {
  return (
    <tr>
      <Td>
        <div className="flex items-center gap-3">
          <Avatar nome={membro.nome} />
          <div className="flex min-w-0 flex-col">
            <span className="font-semibold">
              {membro.nome}
              {souEu && <span className="font-normal text-texto-fraco"> (você)</span>}
            </span>
            <span className="text-sm text-texto-fraco">{membro.email}</span>
          </div>
        </div>
      </Td>
      <Td>
        {souDono ? (
          <select
            aria-label={`Acesso de ${membro.nome}`}
            value={membro.papel}
            disabled={ocupado}
            onChange={(e) => aoMudarPapel(e.target.value as Papel)}
            className="min-h-11 rounded-campo border border-borda-campo bg-superficie px-2"
          >
            {PAPEIS.map((p) => (
              <option key={p} value={p}>
                {ROTULO_PAPEL[p]}
              </option>
            ))}
          </select>
        ) : (
          ROTULO_PAPEL[membro.papel]
        )}
      </Td>
      <Td>{formatarData(membro.desde)}</Td>
      {souDono && (
        <Td>
          <div className="flex justify-end gap-2">
            {confirmando ? (
              <>
                <Botao variante="perigo" onClick={aoConfirmarRemocao}>
                  Sim, remover
                </Botao>
                <Botao variante="secundario" onClick={aoDesistir}>
                  Não
                </Botao>
              </>
            ) : (
              <Botao
                variante="texto"
                disabled={ocupado}
                aria-label={`Remover ${membro.nome} da equipe`}
                onClick={aoPedirRemocao}
              >
                Remover
              </Botao>
            )}
          </div>
        </Td>
      )}
    </tr>
  );
}
