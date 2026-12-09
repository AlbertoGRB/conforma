"use client";

import { useState } from "react";
import { useEu } from "@/features/sessao";
import { ErroDeApi, mensagemParaPessoa } from "@/shared/lib/chamar-api";
import { Aviso } from "@/shared/ui/aviso";
import { Botao } from "@/shared/ui/botao";
import { Bloco } from "@/shared/ui/cabecalho-de-pagina";
import { CampoMarcacao } from "@/shared/ui/campo";
import { Carregando, EstadoErro, SemPermissao } from "@/shared/ui/estados";
import { Selo } from "@/shared/ui/marca";
import { useConectarWhatsapp, useConfigWhatsapp } from "../hooks/use-whatsapp";
import { ROTULO_DA_SITUACAO_DO_WHATSAPP, TOM_DA_SITUACAO_DO_WHATSAPP } from "../model/whatsapp";
import { Desconectar, NumeroConectado } from "./numero-conectado";
import { QrParaLer } from "./qr-para-ler";

function Desconectado({ souDono }: { souDono: boolean }) {
  const conectar = useConectarWhatsapp();
  const [confirmou, setConfirmou] = useState(false);

  return (
    <div className="flex flex-col gap-4">
      <h3 className="text-lg font-semibold">Use um número só para avisos</h3>
      <p className="max-w-2xl text-texto-suave">
        Conecte um número diferente do WhatsApp que o escritório usa para atender. Este número só
        envia avisos do Conforma e não recebe atendimento. Assim, aconteça o que acontecer com ele,
        o WhatsApp do dia a dia do escritório não é afetado.
      </p>
      {souDono ? (
        <>
          <CampoMarcacao
            rotulo="Confirmo que é um número separado, só para avisos"
            checked={confirmou}
            onChange={(e) => setConfirmou(e.target.checked)}
          />
          {conectar.isError && <Aviso tom="erro">{mensagemParaPessoa(conectar.error)}</Aviso>}
          <div>
            <Botao
              disabled={!confirmou}
              carregando={conectar.isPending}
              onClick={() => conectar.mutate()}
            >
              Conectar o número
            </Botao>
          </div>
          {!confirmou && (
            <p className="text-sm text-texto-fraco">
              Marque a confirmação acima para mostrar o código.
            </p>
          )}
        </>
      ) : (
        <p className="text-sm text-texto-fraco">Só quem é dono do escritório conecta o número.</p>
      )}
    </div>
  );
}

function Caiu({ souDono }: { souDono: boolean }) {
  const reconectar = useConectarWhatsapp();
  return (
    <div className="flex flex-col gap-4">
      <Aviso tom="atencao" titulo="O número de avisos caiu">
        Enquanto ele estiver fora do ar, os avisos saem por e-mail. Para voltar a enviar pelo
        WhatsApp, leia um código novo no mesmo número.
      </Aviso>
      {souDono ? (
        <>
          {reconectar.isError && <Aviso tom="erro">{mensagemParaPessoa(reconectar.error)}</Aviso>}
          <div className="flex flex-wrap gap-2">
            <Botao carregando={reconectar.isPending} onClick={() => reconectar.mutate()}>
              Reconectar
            </Botao>
          </div>
          <Desconectar rotulo="Desconectar e trocar o número" />
        </>
      ) : (
        <p className="text-sm text-texto-fraco">
          Peça a quem é dono do escritório para reconectar.
        </p>
      )}
    </div>
  );
}

export function ConexaoWhatsapp() {
  const eu = useEu();
  const config = useConfigWhatsapp();

  if (config.isPending) return <Carregando texto="Carregando o WhatsApp de avisos…" />;
  if (config.isError) {
    if (config.error instanceof ErroDeApi && config.error.codigo === "SEM_PERMISSAO") {
      return <SemPermissao />;
    }
    return (
      <EstadoErro
        mensagem={mensagemParaPessoa(config.error)}
        aoTentarDeNovo={() => config.refetch()}
      />
    );
  }

  const souDono = eu.data?.papel === "dono";
  const { situacao } = config.data;

  return (
    <Bloco aria-labelledby="titulo-whatsapp" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="titulo-whatsapp" className="text-lg font-semibold">
          WhatsApp de avisos do escritório
        </h2>
        <Selo tom={TOM_DA_SITUACAO_DO_WHATSAPP[situacao]}>
          {ROTULO_DA_SITUACAO_DO_WHATSAPP[situacao]}
        </Selo>
      </div>

      {situacao === "desconectado" && <Desconectado souDono={souDono} />}
      {situacao === "aguardando_qr" &&
        (souDono ? (
          <QrParaLer />
        ) : (
          <p className="text-texto-suave">
            O número está esperando a leitura do código. Quem é dono do escritório conclui a
            conexão.
          </p>
        ))}
      {situacao === "conectado" && <NumeroConectado config={config.data} souDono={souDono} />}
      {situacao === "caiu" && <Caiu souDono={souDono} />}
    </Bloco>
  );
}
