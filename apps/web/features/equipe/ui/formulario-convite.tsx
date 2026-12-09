"use client";

import { useState, type FormEvent } from "react";
import { PAPEIS, convidarEntrada, type ConviteEnviado, type Papel } from "@/shared/contratos/v1";
import { separarErro, validarComSchema, type ErrosPorCampo } from "@/shared/lib/erros-de-campo";
import { DESCRICAO_PAPEL, ROTULO_PAPEL } from "@/shared/lib/rotulos";
import { Aviso } from "@/shared/ui/aviso";
import { Botao } from "@/shared/ui/botao";
import { CampoSelecao, CampoTexto } from "@/shared/ui/campo";
import { useConvidar } from "../hooks/use-equipe";

export function FormularioConvite({
  aoConvidar,
  aoCancelar,
}: {
  aoConvidar: (convite: ConviteEnviado) => void;
  aoCancelar: () => void;
}) {
  const convidar = useConvidar();
  const [email, setEmail] = useState("");
  const [papel, setPapel] = useState<Papel>("analista");
  const [erros, setErros] = useState<ErrosPorCampo>({});
  const [geral, setGeral] = useState<string>();

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    setGeral(undefined);
    const resultado = validarComSchema(convidarEntrada, { email, papel });
    if (!resultado.ok) return setErros(resultado.erros);
    setErros({});
    convidar.mutate(resultado.dados, {
      onSuccess: (convite) => aoConvidar(convite),
      onError: (erro) => {
        const separado = separarErro(erro, {
          duplicado: "email",
          mensagemDuplicado: "Essa pessoa já está na equipe ou já tem um convite.",
        });
        setErros(separado.campos);
        setGeral(separado.geral);
      },
    });
  }

  return (
    <form
      onSubmit={enviar}
      noValidate
      aria-label="Convidar pessoa"
      className="flex flex-col gap-4 rounded-bloco border border-borda bg-fundo p-4"
    >
      {geral && <Aviso tom="erro">{geral}</Aviso>}
      <div className="grid gap-4 sm:grid-cols-2">
        <CampoTexto
          rotulo="E-mail da pessoa"
          type="email"
          autoComplete="off"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          erro={erros.email}
        />
        <CampoSelecao
          rotulo="Acesso"
          value={papel}
          onChange={(e) => setPapel(e.target.value as Papel)}
          erro={erros.papel}
          dica={DESCRICAO_PAPEL[papel]}
        >
          {PAPEIS.map((p) => (
            <option key={p} value={p}>
              {ROTULO_PAPEL[p]}
            </option>
          ))}
        </CampoSelecao>
      </div>
      <p className="text-sm text-texto-suave">
        O convite vale por 7 dias e só funciona para quem entrar com este mesmo e-mail.
      </p>
      <div className="flex flex-wrap gap-2">
        <Botao type="submit" carregando={convidar.isPending}>
          {convidar.isPending ? "Enviando…" : "Enviar convite"}
        </Botao>
        <Botao variante="secundario" onClick={aoCancelar}>
          Cancelar
        </Botao>
      </div>
    </form>
  );
}
