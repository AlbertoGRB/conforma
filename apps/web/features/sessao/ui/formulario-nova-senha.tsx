"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { novaSenhaEntrada } from "@/shared/contratos/v1";
import { separarErro, validarComSchema, type ErrosPorCampo } from "@/shared/lib/erros-de-campo";
import { Aviso } from "@/shared/ui/aviso";
import { Botao } from "@/shared/ui/botao";
import { CampoSenha } from "@/shared/ui/campo";
import { useTrocarSenha } from "../hooks/use-acesso";

export function FormularioNovaSenha() {
  const roteador = useRouter();
  const trocar = useTrocarSenha();
  const [senha, setSenha] = useState("");
  const [erros, setErros] = useState<ErrosPorCampo>({});
  const [geral, setGeral] = useState<string>();

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    setGeral(undefined);
    const resultado = validarComSchema(novaSenhaEntrada, { senha });
    if (!resultado.ok) return setErros(resultado.erros);
    setErros({});
    trocar.mutate(resultado.dados, {
      onSuccess: () => roteador.replace("/painel"),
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
      <CampoSenha
        rotulo="Nova senha"
        autoComplete="new-password"
        value={senha}
        onChange={(e) => setSenha(e.target.value)}
        erro={erros.senha}
        dica="Pelo menos 10 caracteres."
      />
      <Botao type="submit" carregando={trocar.isPending} className="min-h-12">
        {trocar.isPending ? "Salvando…" : "Salvar a nova senha"}
      </Botao>
    </form>
  );
}
