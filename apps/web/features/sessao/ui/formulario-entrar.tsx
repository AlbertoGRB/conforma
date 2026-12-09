"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { entrarEntrada } from "@/shared/contratos/v1";
import { destinoSeguro } from "@/shared/lib/destino-seguro";
import { separarErro, validarComSchema, type ErrosPorCampo } from "@/shared/lib/erros-de-campo";
import { Aviso } from "@/shared/ui/aviso";
import { Botao } from "@/shared/ui/botao";
import { CampoSenha, CampoTexto } from "@/shared/ui/campo";
import { useEntrar } from "../hooks/use-acesso";

export function FormularioEntrar({ proximo }: { proximo?: string | undefined }) {
  const roteador = useRouter();
  const entrar = useEntrar();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erros, setErros] = useState<ErrosPorCampo>({});
  const [geral, setGeral] = useState<string>();

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    setGeral(undefined);
    const resultado = validarComSchema(entrarEntrada, { email, senha });
    if (!resultado.ok) return setErros(resultado.erros);
    setErros({});
    entrar.mutate(resultado.dados, {
      onSuccess: (eu) => {
        roteador.replace(destinoSeguro(proximo, eu.escritorio ? "/painel" : "/boas-vindas"));
      },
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
      <CampoSenha
        rotulo="Senha"
        autoComplete="current-password"
        value={senha}
        onChange={(e) => setSenha(e.target.value)}
        erro={erros.senha}
        aoLadoDoRotulo={
          <Link href="/esqueci-senha" className="text-sm">
            Esqueci a senha
          </Link>
        }
      />
      <Botao type="submit" carregando={entrar.isPending} className="min-h-12">
        {entrar.isPending ? "Entrando…" : "Entrar"}
      </Botao>
    </form>
  );
}
