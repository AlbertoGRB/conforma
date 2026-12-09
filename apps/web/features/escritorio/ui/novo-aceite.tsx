"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import type { DOCUMENTOS_DE_ACEITE } from "@/shared/contratos/v1";
import { ErroDeApi, mensagemParaPessoa } from "@/shared/lib/chamar-api";
import { destinoSeguro } from "@/shared/lib/destino-seguro";
import { Aviso } from "@/shared/ui/aviso";
import { Botao } from "@/shared/ui/botao";
import { CampoMarcacao } from "@/shared/ui/campo";
import { Carregando, EstadoErro } from "@/shared/ui/estados";
import { MolduraDeAcesso } from "@/shared/ui/moldura-de-acesso";
import { useEu, useSair } from "@/features/sessao";
import { useRegistrarAceites } from "../hooks/use-escritorio";
import {
  ENDERECO_DO_DOCUMENTO,
  NOME_DO_DOCUMENTO,
  VERSAO_DOS_DOCUMENTOS,
  type Documento,
} from "../model/documentos";

const ACEITE_PENDENTE = "Aceite para continuar.";

function ListaDeDocumentos({ pendentes }: { pendentes: Documento[] }) {
  return (
    <ul className="flex flex-col gap-2" aria-label="Documentos pendentes">
      {pendentes.map((documento) => (
        <li key={documento}>
          <a href={ENDERECO_DO_DOCUMENTO[documento]} target="_blank" rel="noopener noreferrer">
            {NOME_DO_DOCUMENTO[documento]}
          </a>
        </li>
      ))}
    </ul>
  );
}

/**
 * Tela de quem entra com documentos novos para aceitar. O aceite é em nome do escritório e,
 * pela matriz de papéis da spec 001, só o dono dá. Depois do aceite volta para onde a pessoa ia.
 */
export function NovoAceite({ proximo }: { proximo?: string | undefined }) {
  const roteador = useRouter();
  const eu = useEu();
  const registrar = useRegistrarAceites();
  const sair = useSair();
  const destino = destinoSeguro(proximo);

  const [marcados, setMarcados] = useState<Partial<Record<Documento, boolean>>>({});
  const [faltou, setFaltou] = useState(false);
  const [geral, setGeral] = useState<string>();

  const semPendencia = eu.data !== undefined && eu.data.aceitesPendentes.length === 0;
  useEffect(() => {
    if (semPendencia && !registrar.isPending) roteador.replace(destino);
  }, [semPendencia, registrar.isPending, roteador, destino]);

  if (eu.isPending || semPendencia) return <Carregando />;
  if (eu.isError) {
    const semSessao = eu.error instanceof ErroDeApi && eu.error.codigo === "SEM_SESSAO";
    if (!semSessao) {
      return (
        <EstadoErro mensagem={mensagemParaPessoa(eu.error)} aoTentarDeNovo={() => eu.refetch()} />
      );
    }
    return <Carregando />;
  }

  const pendentes: (typeof DOCUMENTOS_DE_ACEITE)[number][] = eu.data.aceitesPendentes;

  if (eu.data.papel !== "dono") {
    return (
      <MolduraDeAcesso
        titulo="Documentos novos para aceitar"
        subtitulo="Os termos do Conforma mudaram."
      >
        <Aviso tom="atencao" titulo="O dono do escritório precisa aceitar">
          O aceite é feito em nome do escritório e só o dono pode dá-lo. Peça a ele que entre no
          Conforma e aceite os documentos abaixo. Você pode ler cada um agora.
        </Aviso>
        <ListaDeDocumentos pendentes={pendentes} />
        <Botao
          variante="secundario"
          carregando={sair.isPending}
          className="self-start"
          onClick={() => sair.mutate(undefined, { onSettled: () => roteador.replace("/entrar") })}
        >
          Sair
        </Botao>
      </MolduraDeAcesso>
    );
  }

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    setGeral(undefined);
    if (!pendentes.every((documento) => marcados[documento])) {
      setFaltou(true);
      return;
    }
    setFaltou(false);
    try {
      await registrar.mutateAsync({
        documentos: pendentes.map((documento) => ({
          documento,
          versao: VERSAO_DOS_DOCUMENTOS,
        })),
      });
    } catch (erro) {
      setGeral(mensagemParaPessoa(erro));
      return;
    }
    roteador.replace(destino);
  }

  return (
    <MolduraDeAcesso
      titulo="Documentos novos para aceitar"
      subtitulo="Leia e aceite para continuar usando o Conforma."
    >
      <form onSubmit={enviar} noValidate className="flex flex-col gap-5">
        {geral && <Aviso tom="erro">{geral}</Aviso>}
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 text-sm font-semibold">Aceite em nome do escritório</legend>
          {pendentes.map((documento) => (
            <CampoMarcacao
              key={documento}
              checked={marcados[documento] ?? false}
              onChange={(e) => setMarcados((m) => ({ ...m, [documento]: e.target.checked }))}
              erro={faltou && !marcados[documento] ? ACEITE_PENDENTE : undefined}
              rotulo={
                <>
                  Li e aceito:{" "}
                  <a
                    href={ENDERECO_DO_DOCUMENTO[documento]}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {NOME_DO_DOCUMENTO[documento]}
                  </a>
                </>
              }
            />
          ))}
        </fieldset>
        <Botao type="submit" carregando={registrar.isPending} className="min-h-12 self-start">
          Aceitar e continuar
        </Botao>
      </form>
    </MolduraDeAcesso>
  );
}
