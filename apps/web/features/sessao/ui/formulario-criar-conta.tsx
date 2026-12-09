"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { criarContaEntrada } from "@/shared/contratos/v1";
import { separarErro, validarComSchema, type ErrosPorCampo } from "@/shared/lib/erros-de-campo";
import { Aviso } from "@/shared/ui/aviso";
import { Botao } from "@/shared/ui/botao";
import { CampoSenha, CampoTexto } from "@/shared/ui/campo";
import { Turnstile } from "@/shared/ui/turnstile";
import { useCriarConta } from "../hooks/use-acesso";

export function FormularioCriarConta() {
  const roteador = useRouter();
  const criar = useCriarConta();
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [erros, setErros] = useState<ErrosPorCampo>({});
  const [geral, setGeral] = useState<string>();

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    setGeral(undefined);
    const resultado = validarComSchema(criarContaEntrada, {
      nome,
      email,
      senha,
      tokenTurnstile: token ?? "",
    });
    if (!resultado.ok) {
      const { tokenTurnstile, ...doFormulario } = resultado.erros;
      return setErros(
        tokenTurnstile
          ? { ...doFormulario, verificacao: "Confirme que você não é um robô." }
          : doFormulario,
      );
    }
    setErros({});
    criar.mutate(resultado.dados, {
      onSuccess: ({ confirmarEmail }) =>
        roteador.push(confirmarEmail ? "/confira-seu-email?motivo=conta" : "/boas-vindas"),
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
        rotulo="Seu nome"
        autoComplete="name"
        value={nome}
        onChange={(e) => setNome(e.target.value)}
        erro={erros.nome}
      />
      <CampoTexto
        rotulo="E-mail"
        type="email"
        autoComplete="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        erro={erros.email}
      />
      <CampoSenha
        rotulo="Senha"
        autoComplete="new-password"
        value={senha}
        onChange={(e) => setSenha(e.target.value)}
        erro={erros.senha}
        dica="Pelo menos 10 caracteres."
      />
      <div className="flex flex-col gap-1">
        <Turnstile aoMudar={setToken} />
        {erros.verificacao && (
          <p role="alert" className="text-sm font-semibold text-erro">
            {erros.verificacao}
          </p>
        )}
      </div>
      <Botao type="submit" carregando={criar.isPending} className="min-h-12">
        {criar.isPending ? "Criando a conta…" : "Criar conta"}
      </Botao>
    </form>
  );
}
