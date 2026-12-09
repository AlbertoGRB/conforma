"use client";

import { useEffect, useState } from "react";
import { mensagemParaPessoa } from "@/shared/lib/chamar-api";
import { Aviso } from "@/shared/ui/aviso";
import { Botao } from "@/shared/ui/botao";
import { Carregando, EstadoErro } from "@/shared/ui/estados";
import { useConectarWhatsapp, useDesconectarWhatsapp, useQrCode } from "../hooks/use-whatsapp";
import { qrExpirou } from "../model/whatsapp";

export function QrParaLer() {
  const qr = useQrCode(true);
  const gerarOutro = useConectarWhatsapp();
  const cancelar = useDesconectarWhatsapp();
  const [agora, setAgora] = useState(() => Date.now());

  const codigo = qr.data && !("situacao" in qr.data) ? qr.data : null;
  const expiraEm = codigo?.expiraEm;
  useEffect(() => {
    if (!expiraEm) return;
    const relogio = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(relogio);
  }, [expiraEm]);

  if (qr.isPending) return <Carregando texto="Gerando o código…" />;
  if (qr.isError) {
    return (
      <EstadoErro mensagem={mensagemParaPessoa(qr.error)} aoTentarDeNovo={() => qr.refetch()} />
    );
  }
  if (!codigo) {
    return (
      <Aviso tom="sucesso" titulo="Número conectado">
        Só um instante, estamos atualizando a tela.
      </Aviso>
    );
  }

  const expirou = qrExpirou(codigo, agora);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-5 sm:grid-cols-[auto_1fr] sm:items-start">
        {/* O código vem do servidor como data URL de PNG: não há o que otimizar. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={codigo.qr}
          alt="Código QR para conectar o WhatsApp de avisos. Leia com o celular do número de avisos."
          width={240}
          height={240}
          className={`size-60 rounded-campo border border-borda bg-white p-2 ${expirou ? "opacity-30" : ""}`}
        />
        <ol className="list-decimal pl-5 text-texto-suave">
          <li>Abra o WhatsApp no celular do número de avisos.</li>
          <li>Toque em Aparelhos conectados e depois em Conectar aparelho.</li>
          <li>Aponte a câmera para este código.</li>
        </ol>
      </div>

      {expirou ? (
        <Aviso tom="atencao" titulo="O código expirou">
          Gere um código novo e leia de novo.
        </Aviso>
      ) : (
        <p className="text-sm text-texto-fraco" aria-live="polite">
          Esperando a leitura. A tela muda sozinha quando o número conectar.
        </p>
      )}
      {gerarOutro.isError && <Aviso tom="erro">{mensagemParaPessoa(gerarOutro.error)}</Aviso>}
      {cancelar.isError && <Aviso tom="erro">{mensagemParaPessoa(cancelar.error)}</Aviso>}

      <div className="flex flex-wrap gap-2">
        <Botao
          variante={expirou ? "primario" : "secundario"}
          carregando={gerarOutro.isPending}
          onClick={() => gerarOutro.mutate()}
        >
          Gerar outro código
        </Botao>
        <Botao variante="texto" carregando={cancelar.isPending} onClick={() => cancelar.mutate()}>
          Cancelar a conexão
        </Botao>
      </div>
    </div>
  );
}
