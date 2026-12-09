"use client";

import { useState, type FormEvent } from "react";
import {
  CANAIS,
  atualizarContatoEntrada,
  contatoEntrada,
  type Canal,
  type Contato,
} from "@/shared/contratos/v1";
import { separarErro, validarComSchema, type ErrosPorCampo } from "@/shared/lib/erros-de-campo";
import { formatarTelefone, telefoneParaE164 } from "@/shared/lib/formatacao";
import { Aviso } from "@/shared/ui/aviso";
import { Botao } from "@/shared/ui/botao";
import { CampoMarcacao, CampoSelecao, CampoTexto } from "@/shared/ui/campo";
import { useAtualizarContato, useCriarContato } from "../hooks/use-contatos";

const ROTULO_CANAL: Record<Canal, string> = { whatsapp: "WhatsApp", email: "E-mail" };

export function FormularioContato({
  clienteId,
  contato,
  aoSalvar,
  aoCancelar,
}: {
  clienteId: string;
  contato?: Contato;
  aoSalvar: () => void;
  aoCancelar: () => void;
}) {
  const criar = useCriarContato(clienteId);
  const atualizar = useAtualizarContato(clienteId, contato?.id ?? "");

  const [nome, setNome] = useState(contato?.nome ?? "");
  const [cargo, setCargo] = useState(contato?.cargo ?? "");
  const [telefone, setTelefone] = useState(
    contato?.telefone ? formatarTelefone(contato.telefone) : "",
  );
  const [email, setEmail] = useState(contato?.email ?? "");
  const [canal, setCanal] = useState<Canal | "">(contato?.canalPreferido ?? "");
  const [recebeAvisos, setRecebeAvisos] = useState(contato?.recebeAvisos ?? true);
  const [erros, setErros] = useState<ErrosPorCampo>({});
  const [geral, setGeral] = useState<string>();

  const enviando = criar.isPending || atualizar.isPending;

  function falhou(erro: unknown) {
    const separado = separarErro(erro);
    setErros(separado.campos);
    setGeral(separado.geral);
  }

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    setGeral(undefined);
    const e164 = telefoneParaE164(telefone);

    if (contato) {
      const resultado = validarComSchema(atualizarContatoEntrada, {
        nome,
        cargo: cargo.trim() || null,
        telefone: e164 ?? null,
        email: email.trim() || null,
        canalPreferido: canal || null,
        recebeAvisos,
      });
      if (!resultado.ok) return setErros(resultado.erros);
      setErros({});
      atualizar.mutate(resultado.dados, { onSuccess: aoSalvar, onError: falhou });
      return;
    }

    const resultado = validarComSchema(contatoEntrada, {
      nome,
      cargo: cargo.trim() || undefined,
      telefone: e164,
      email: email.trim() || undefined,
      canalPreferido: canal || undefined,
      recebeAvisos,
    });
    if (!resultado.ok) return setErros(resultado.erros);
    setErros({});
    criar.mutate(resultado.dados, { onSuccess: aoSalvar, onError: falhou });
  }

  return (
    <form
      onSubmit={enviar}
      noValidate
      aria-label={contato ? `Editar ${contato.nome}` : "Novo contato"}
      className="flex flex-col gap-4 rounded-bloco border border-borda bg-fundo p-4"
    >
      {geral && <Aviso tom="erro">{geral}</Aviso>}
      <div className="grid gap-4 sm:grid-cols-2">
        <CampoTexto
          rotulo="Nome do contato"
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          erro={erros.nome}
          autoComplete="off"
        />
        <CampoTexto
          rotulo="Cargo"
          value={cargo}
          onChange={(e) => setCargo(e.target.value)}
          erro={erros.cargo}
          autoComplete="off"
        />
        <CampoTexto
          rotulo="Telefone"
          type="tel"
          value={telefone}
          onChange={(e) => setTelefone(e.target.value)}
          erro={erros.telefone}
          dica="Com o DDD. Exemplo: (11) 91234-5678."
          autoComplete="off"
        />
        <CampoTexto
          rotulo="E-mail do contato"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          erro={erros.email}
          autoComplete="off"
        />
        <CampoSelecao
          rotulo="Canal preferido"
          value={canal}
          onChange={(e) => setCanal(e.target.value as Canal | "")}
          erro={erros.canalPreferido}
        >
          <option value="">Sem preferência</option>
          {CANAIS.map((c) => (
            <option key={c} value={c}>
              {ROTULO_CANAL[c]}
            </option>
          ))}
        </CampoSelecao>
      </div>
      <CampoMarcacao
        rotulo="Recebe os avisos do escritório"
        checked={recebeAvisos}
        onChange={(e) => setRecebeAvisos(e.target.checked)}
      />
      <div className="flex flex-wrap gap-2">
        <Botao type="submit" carregando={enviando}>
          {enviando ? "Salvando…" : contato ? "Salvar contato" : "Adicionar contato"}
        </Botao>
        <Botao variante="secundario" onClick={aoCancelar}>
          Cancelar
        </Botao>
      </div>
    </form>
  );
}

export { ROTULO_CANAL };
