"use client";

import { useState, type FormEvent } from "react";
import type { ConfigWhatsapp } from "@/shared/contratos/v1-whatsapp";
import { TESTES_POR_DIA } from "@/shared/contratos/v1-whatsapp";
import { ErroDeApi, mensagemParaPessoa } from "@/shared/lib/chamar-api";
import { Aviso } from "@/shared/ui/aviso";
import { Botao } from "@/shared/ui/botao";
import { CampoAreaDeTexto, CampoTexto } from "@/shared/ui/campo";
import {
  useAtualizarConfigWhatsapp,
  useDesconectarWhatsapp,
  useEnviarTeste,
} from "../hooks/use-whatsapp";
import {
  formularioDaConfig,
  telefoneDoTeste,
  validarConfig,
  type ErrosDaConfig,
  type FormularioDaConfig,
} from "../model/whatsapp";

function ConfiguracaoDoEnvio({ config, souDono }: { config: ConfigWhatsapp; souDono: boolean }) {
  const atualizar = useAtualizarConfigWhatsapp();
  const [form, setForm] = useState<FormularioDaConfig>(() => formularioDaConfig(config));
  const [erros, setErros] = useState<ErrosDaConfig>({});
  const [salvo, setSalvo] = useState(false);

  const campo = (nome: keyof FormularioDaConfig) => ({
    value: form[nome],
    disabled: !souDono || atualizar.isPending,
    onChange: (e: { target: { value: string } }) => {
      setSalvo(false);
      setForm({ ...form, [nome]: e.target.value });
    },
  });

  function salvar(evento: FormEvent) {
    evento.preventDefault();
    const conferido = validarConfig(form);
    if ("erros" in conferido) {
      setErros(conferido.erros);
      return;
    }
    setErros({});
    atualizar.mutate(conferido.corpo, { onSuccess: () => setSalvo(true) });
  }

  return (
    <form onSubmit={salvar} noValidate className="flex flex-col gap-4">
      <h3 className="text-lg font-semibold">Envio</h3>
      <div className="grid max-w-2xl gap-4 sm:grid-cols-3">
        <CampoTexto
          rotulo="Teto de mensagens por dia"
          type="number"
          inputMode="numeric"
          min={1}
          max={150}
          erro={erros.tetoDiario}
          dica="Até 150."
          {...campo("tetoDiario")}
        />
        <CampoTexto
          rotulo="Enviar a partir das"
          type="time"
          erro={erros.janela}
          {...campo("inicio")}
        />
        <CampoTexto rotulo="Enviar até as" type="time" {...campo("fim")} />
      </div>
      <p className="text-sm text-texto-fraco">
        Fora desse horário, os avisos esperam ou saem por e-mail. Entre um envio e outro há um
        intervalo, e nada sai em massa.
      </p>
      <div className="max-w-2xl">
        <CampoAreaDeTexto
          rotulo="Resposta automática para quem responder"
          erro={erros.respostaAutomatica}
          dica="Cada pessoa recebe no máximo uma vez a cada 24 horas."
          maxLength={1000}
          {...campo("respostaAutomatica")}
        />
      </div>
      <div className="max-w-2xl">
        <CampoTexto
          rotulo="Canal de atendimento"
          erro={erros.canalAtendimento}
          dica="Onde falar com o escritório, por exemplo o WhatsApp de sempre. Vai na resposta automática."
          maxLength={300}
          {...campo("canalAtendimento")}
        />
      </div>

      {atualizar.isError && <Aviso tom="erro">{mensagemParaPessoa(atualizar.error)}</Aviso>}
      {salvo && <Aviso tom="sucesso">Alterações salvas.</Aviso>}
      {souDono ? (
        <div>
          <Botao type="submit" carregando={atualizar.isPending}>
            Salvar
          </Botao>
        </div>
      ) : (
        <p className="text-sm text-texto-fraco">Só quem é dono do escritório muda estas opções.</p>
      )}
    </form>
  );
}

function TesteDeEnvio() {
  const teste = useEnviarTeste();
  const [telefone, setTelefone] = useState("");
  const [erro, setErro] = useState<string | undefined>();

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    const e164 = telefoneDoTeste(telefone);
    if (!e164) {
      setErro("Informe um telefone com DDD, por exemplo (11) 91234-5678.");
      return;
    }
    setErro(undefined);
    teste.mutate({ telefone: e164 });
  }

  const passouDoLimite = teste.error instanceof ErroDeApi && teste.error.codigo === "LIMITE";

  return (
    <form onSubmit={enviar} noValidate className="flex flex-col gap-3">
      <h3 className="text-lg font-semibold">Mensagem de teste</h3>
      <div className="max-w-md">
        <CampoTexto
          rotulo="Telefone que recebe o teste"
          type="tel"
          autoComplete="off"
          value={telefone}
          onChange={(e) => setTelefone(e.target.value)}
          erro={erro}
          dica={`Até ${TESTES_POR_DIA} testes por dia.`}
        />
      </div>
      {teste.isError && (
        <Aviso tom="erro">
          {passouDoLimite
            ? `Você já fez os ${TESTES_POR_DIA} testes de hoje. Tente de novo amanhã.`
            : mensagemParaPessoa(teste.error)}
        </Aviso>
      )}
      {teste.isSuccess && (
        <Aviso tom="sucesso">Teste na fila. Em instantes ele aparece no Histórico de envios.</Aviso>
      )}
      <div>
        <Botao type="submit" variante="secundario" carregando={teste.isPending}>
          Enviar mensagem de teste
        </Botao>
      </div>
    </form>
  );
}

export function Desconectar({ rotulo = "Desconectar" }: { rotulo?: string }) {
  const desconectar = useDesconectarWhatsapp();
  const [confirmando, setConfirmando] = useState(false);

  if (!confirmando) {
    return (
      <div>
        <Botao variante="perigo" onClick={() => setConfirmando(true)}>
          {rotulo}
        </Botao>
      </div>
    );
  }
  return (
    <Aviso tom="atencao" titulo="Desconectar o número de avisos?">
      <p>Até conectar de novo, os avisos saem só por e-mail.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Botao
          variante="perigo"
          carregando={desconectar.isPending}
          onClick={() => desconectar.mutate()}
        >
          Sim, desconectar
        </Botao>
        <Botao variante="secundario" onClick={() => setConfirmando(false)}>
          Não
        </Botao>
      </div>
      {desconectar.isError && (
        <p role="alert" className="mt-2 font-semibold">
          {mensagemParaPessoa(desconectar.error)}
        </p>
      )}
    </Aviso>
  );
}

export function NumeroConectado({ config, souDono }: { config: ConfigWhatsapp; souDono: boolean }) {
  const { numeroMascarado, enviadasHoje, tetoDiario } = config;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <p>
          Número de avisos <strong>{numeroMascarado ?? "conectado"}</strong>, conectado.
        </p>
        <label htmlFor="enviadas-hoje" className="font-semibold">
          {enviadasHoje} de {tetoDiario} mensagens enviadas hoje
        </label>
        <progress
          id="enviadas-hoje"
          max={tetoDiario}
          value={Math.min(enviadasHoje, tetoDiario)}
          className="h-3 w-full max-w-md accent-primaria"
        />
        <p className="text-sm text-texto-fraco">
          Envia só para os contatos cadastrados dos seus clientes, nunca em massa. Se o número cair,
          avisamos você e os avisos saem por e-mail.
        </p>
      </div>

      <ConfiguracaoDoEnvio config={config} souDono={souDono} />
      {souDono && <TesteDeEnvio />}
      {souDono && <Desconectar />}
    </div>
  );
}
