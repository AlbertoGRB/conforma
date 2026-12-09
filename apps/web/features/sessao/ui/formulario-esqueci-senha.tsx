"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { esqueciSenhaEntrada } from "@/shared/contratos/v1";
import { separarErro, validarComSchema, type ErrosPorCampo } from "@/shared/lib/erros-de-campo";
import { Aviso } from "@/shared/ui/aviso";
import { Botao } from "@/shared/ui/botao";
import { CampoTexto } from "@/shared/ui/campo";
import { Turnstile } from "@/shared/ui/turnstile";
import { usePedirNovaSenha } from "../hooks/use-acesso";

export function FormularioEsqueciSenha() {
  const roteador = useRouter();
  const pedir = usePedirNovaSenha();
  const [email, setEmail] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [erros, setErros] = useState<ErrosPorCampo>({});
  const [geral, setGeral] = useState<string>();

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    setGeral(undefined);
    const resultado = validarComSchema(esqueciSenhaEntrada, { email, tokenTurnstile: token ?? "" });
    if (!resultado.ok) {
      const { tokenTurnstile, ...doFormulario } = resultado.erros;
      return setErros(
        tokenTurnstile
          ? { ...doFormulario, verificacao: "Confirme que você não é um robô." }
          : doFormulario,
      );
    }
    setErros({});
    pedir.mutate(resultado.dados, {
      onSuccess: () => roteador.push("/confira-seu-email?motivo=senha"),
      onError: (erro) => {
        const separado = separarErro(erro);
        setErros(separado.campos);
        setGeral(separado.geral);
      },
    });
  }

  return (
    <form onSubmit={enviar} noValidate className="flex flex-col gap-4">
      {geral && <Aviso tom="erro">{geral}</Aviso>}
      <CampoTexto
        rotulo="E-mail"
        type="email"
        autoComplete="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        erro={erros.email}
      />
      <div className="flex flex-col gap-1">
        <Turnstile aoMudar={setToken} />
        {erros.verificacao && (
          <p role="alert" className="text-sm font-semibold text-erro">
            {erros.verificacao}
          </p>
        )}
      </div>
      <Botao type="submit" carregando={pedir.isPending} className="min-h-12">
        {pedir.isPending ? "Enviando…" : "Enviar o link"}
      </Botao>
    </form>
  );
}
