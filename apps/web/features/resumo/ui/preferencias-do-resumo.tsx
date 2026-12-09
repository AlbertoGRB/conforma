"use client";

import { useState, type FormEvent } from "react";
import type { PreferenciaDoResumo } from "@/shared/contratos/v1-resumo";
import { mensagemParaPessoa } from "@/shared/lib/chamar-api";
import { Aviso } from "@/shared/ui/aviso";
import { Botao } from "@/shared/ui/botao";
import { Bloco } from "@/shared/ui/cabecalho-de-pagina";
import { CampoMarcacao, CampoTexto } from "@/shared/ui/campo";
import { Carregando, EstadoErro } from "@/shared/ui/estados";
import {
  useConfirmarTelefoneDoResumo,
  usePedirCodigoDoResumo,
  usePreferenciaDoResumo,
  useSalvarPreferenciaDoResumo,
} from "../hooks/use-resumo";
import { conferirCodigo, conferirTelefone } from "../model/resumo";

/** O e-mail e a retirada do número: o que a pessoa muda sem precisar de código. */
function FormularioDoEmail({ atual }: { atual: PreferenciaDoResumo }) {
  const salvar = useSalvarPreferenciaDoResumo();
  const [emailLigado, setEmailLigado] = useState(atual.emailLigado);
  const [salvo, setSalvo] = useState(false);

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    setSalvo(false);
    salvar.mutate({ emailLigado, retirarWhatsapp: false }, { onSuccess: () => setSalvo(true) });
  }

  return (
    <form onSubmit={enviar} noValidate className="flex flex-col gap-3">
      {salvar.isError && <Aviso tom="erro">{mensagemParaPessoa(salvar.error)}</Aviso>}
      {salvo && <Aviso tom="sucesso">Pronto, a sua escolha foi salva.</Aviso>}
      <fieldset className="flex flex-col gap-2">
        <legend className="text-lg font-semibold">E-mail</legend>
        <CampoMarcacao
          rotulo="Receber o resumo por e-mail, nos dias úteis"
          checked={emailLigado}
          onChange={(e) => setEmailLigado(e.target.checked)}
        />
        <p className="text-sm text-texto-suave">
          Só sai quando há novidade para você. Todo e-mail traz um link para parar de receber.
        </p>
      </fieldset>
      <div>
        <Botao type="submit" carregando={salvar.isPending}>
          {salvar.isPending ? "Salvando…" : "Salvar"}
        </Botao>
      </div>
    </form>
  );
}

/**
 * O WhatsApp só liga com um número que a própria pessoa provou ter: o Conforma manda um código para
 * ele e o número só vale depois que ela o digita. Número errado nunca recebe o resumo.
 */
function CanalWhatsapp({ atual }: { atual: PreferenciaDoResumo }) {
  const pedir = usePedirCodigoDoResumo();
  const confirmar = useConfirmarTelefoneDoResumo();
  const retirar = useSalvarPreferenciaDoResumo();
  const [telefone, setTelefone] = useState("");
  const [codigo, setCodigo] = useState("");
  const [enviadoPara, setEnviadoPara] = useState<string | null>(null);
  const [erro, setErro] = useState<string | undefined>();
  const [erroDoCodigo, setErroDoCodigo] = useState<string | undefined>();

  if (atual.whatsappTelefone !== null) {
    return (
      <div className="flex flex-col gap-2">
        <p>
          O resumo vai para {atual.whatsappTelefone} (número confirmado). O e-mail segue como você
          escolheu acima.
        </p>
        {retirar.isError && <Aviso tom="erro">{mensagemParaPessoa(retirar.error)}</Aviso>}
        <div>
          <Botao
            variante="secundario"
            carregando={retirar.isPending}
            onClick={() =>
              retirar.mutate({ emailLigado: atual.emailLigado, retirarWhatsapp: true })
            }
          >
            Retirar o número
          </Botao>
        </div>
      </div>
    );
  }

  if (!atual.whatsappDoEscritorioConectado) {
    return (
      <Aviso tom="atencao">
        O WhatsApp do escritório não está conectado, então não dá para ligar o resumo por WhatsApp
        agora. Peça ao dono do escritório para conectar o número de avisos em Configurações ›
        Conexões. Enquanto isso o resumo chega só por e-mail.
      </Aviso>
    );
  }

  function pedirCodigo(evento: FormEvent) {
    evento.preventDefault();
    const conferido = conferirTelefone(telefone);
    if (!conferido.ok) return setErro(conferido.erro);
    setErro(undefined);
    pedir.mutate(
      { telefone: conferido.valor },
      {
        onSuccess: () => {
          setEnviadoPara(conferido.valor);
          setCodigo("");
          setErroDoCodigo(undefined);
        },
      },
    );
  }

  function confirmarCodigo(evento: FormEvent) {
    evento.preventDefault();
    const conferido = conferirCodigo(codigo);
    if (!conferido.ok) return setErroDoCodigo(conferido.erro);
    setErroDoCodigo(undefined);
    confirmar.mutate({ codigo: conferido.valor });
  }

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={pedirCodigo} noValidate className="flex flex-col gap-2">
        <CampoTexto
          rotulo="Seu número com DDD"
          type="tel"
          autoComplete="tel"
          inputMode="tel"
          value={telefone}
          onChange={(e) => setTelefone(e.target.value)}
          erro={erro}
          dica="Só o seu número. Vamos mandar um código para ele pelo WhatsApp do escritório."
        />
        {pedir.isError && <Aviso tom="erro">{mensagemParaPessoa(pedir.error)}</Aviso>}
        <div>
          <Botao type="submit" variante="secundario" carregando={pedir.isPending}>
            {enviadoPara ? "Enviar um novo código" : "Enviar código"}
          </Botao>
        </div>
      </form>

      {enviadoPara && (
        <form onSubmit={confirmarCodigo} noValidate className="flex flex-col gap-2">
          <Aviso tom="info">
            O código foi enviado para {enviadoPara} e vale por 10 minutos. O resumo ainda não vai
            para este número: ele só vale depois que você digitar o código.
          </Aviso>
          <CampoTexto
            rotulo="Código de 6 dígitos"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={codigo}
            onChange={(e) => setCodigo(e.target.value)}
            erro={erroDoCodigo}
            dica="Ao confirmar, você aceita receber o resumo da manhã neste número."
          />
          {confirmar.isError && <Aviso tom="erro">{mensagemParaPessoa(confirmar.error)}</Aviso>}
          <div>
            <Botao type="submit" carregando={confirmar.isPending}>
              Confirmar número
            </Botao>
          </div>
        </form>
      )}
    </div>
  );
}

function Formulario({ atual }: { atual: PreferenciaDoResumo }) {
  return (
    <div className="flex flex-col gap-6">
      <FormularioDoEmail atual={atual} />
      <section aria-labelledby="titulo-whatsapp" className="flex flex-col gap-2">
        <h3 id="titulo-whatsapp" className="text-lg font-semibold">
          WhatsApp
        </h3>
        <CanalWhatsapp atual={atual} />
      </section>
    </div>
  );
}

export function PreferenciasDoResumo() {
  const preferencia = usePreferenciaDoResumo();
  if (preferencia.isPending) return <Carregando texto="Carregando as suas escolhas…" />;
  if (preferencia.isError) {
    return (
      <EstadoErro
        mensagem={mensagemParaPessoa(preferencia.error)}
        aoTentarDeNovo={() => void preferencia.refetch()}
      />
    );
  }
  return (
    <Bloco aria-labelledby="titulo-do-resumo" className="flex max-w-2xl flex-col gap-4">
      <h2 id="titulo-do-resumo" className="text-xl font-semibold">
        Resumo da manhã
      </h2>
      <p className="text-texto-suave">
        De segunda a sexta, exceto feriados, o Conforma conta o que mudou para você: pendências
        novas, notas faltando e avisos com falha. Cada pessoa da equipe escolhe o que recebe.
      </p>
      <Formulario atual={preferencia.data} />
    </Bloco>
  );
}
