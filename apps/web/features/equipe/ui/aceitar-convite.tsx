"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { criarContaPeloConviteEntrada, type ConviteParaCadastro } from "@/shared/contratos/v1";
import { ErroDeApi, mensagemParaPessoa } from "@/shared/lib/chamar-api";
import { separarErro, validarComSchema, type ErrosPorCampo } from "@/shared/lib/erros-de-campo";
import { formatarData } from "@/shared/lib/formatacao";
import { ROTULO_PAPEL } from "@/shared/lib/rotulos";
import { useEu, useSair } from "@/features/sessao";
import { Aviso } from "@/shared/ui/aviso";
import { Botao, LinkBotao } from "@/shared/ui/botao";
import { CampoSenha, CampoTexto } from "@/shared/ui/campo";
import { Carregando } from "@/shared/ui/estados";
import { useAceitarConvite, useConviteDoLink, useCriarContaPeloConvite } from "../hooks/use-equipe";

export function AceitarConvite({ token }: { token?: string | undefined }) {
  if (!token) {
    return (
      <Aviso tom="atencao" titulo="O link do convite está incompleto">
        Abra de novo o link que veio no e-mail do convite.
      </Aviso>
    );
  }
  return <ConviteDoLink token={token} />;
}

/**
 * O link do e-mail resolve tudo: quem não tem conta cria o acesso aqui (já dentro do escritório),
 * quem tem conta entra e aceita, e quem está com outra conta aberta é avisado.
 */
function ConviteDoLink({ token }: { token: string }) {
  const convite = useConviteDoLink(token);
  const eu = useEu();

  if (convite.isPending || eu.isPending) return <Carregando />;
  if (convite.isError) {
    return (
      <Aviso tom="atencao" titulo="Não foi possível abrir o convite">
        {mensagemParaPessoa(convite.error)}
      </Aviso>
    );
  }

  const dados = convite.data;
  const semSessao = eu.error instanceof ErroDeApi && eu.error.codigo === "SEM_SESSAO";
  const contaAberta = semSessao ? undefined : eu.data;

  let acao;
  if (contaAberta) {
    acao =
      contaAberta.usuario.email.toLowerCase() === dados.email.toLowerCase() ? (
        <AceitarComASessao token={token} />
      ) : (
        <OutraContaAberta emailDoConvite={dados.email} emailDaSessao={contaAberta.usuario.email} />
      );
  } else if (dados.temConta) {
    acao = <EntrarParaAceitar token={token} email={dados.email} />;
  } else {
    acao = <CriarAcesso token={token} email={dados.email} />;
  }

  return (
    <div className="flex flex-col gap-5">
      <ResumoDoConvite convite={dados} />
      {acao}
    </div>
  );
}

function ResumoDoConvite({ convite }: { convite: ConviteParaCadastro }) {
  return (
    <div className="flex flex-col gap-1">
      <p>
        <strong>{convite.escritorioNome}</strong> convidou você para a equipe, com o papel de{" "}
        {ROTULO_PAPEL[convite.papel]}.
      </p>
      <p className="text-sm text-texto-fraco">
        O link vale até {formatarData(convite.expiraEm)} e só pode ser usado uma vez.
      </p>
    </div>
  );
}

function CriarAcesso({ token, email }: { token: string; email: string }) {
  const roteador = useRouter();
  const criar = useCriarContaPeloConvite();
  const [nome, setNome] = useState("");
  const [senha, setSenha] = useState("");
  const [erros, setErros] = useState<ErrosPorCampo>({});
  const [geral, setGeral] = useState<string>();

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    setGeral(undefined);
    const resultado = validarComSchema(criarContaPeloConviteEntrada, { token, nome, senha });
    if (!resultado.ok) {
      if (resultado.erros.token)
        return setGeral("Abra de novo o link que veio no e-mail do convite.");
      return setErros(resultado.erros);
    }
    setErros({});
    criar.mutate(resultado.dados, {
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
      <CampoTexto
        rotulo="E-mail"
        type="email"
        value={email}
        readOnly
        dica="O acesso é criado com o e-mail que recebeu o convite."
      />
      <CampoTexto
        rotulo="Seu nome"
        autoComplete="name"
        value={nome}
        onChange={(e) => setNome(e.target.value)}
        erro={erros.nome}
      />
      <CampoSenha
        rotulo="Senha"
        autoComplete="new-password"
        value={senha}
        onChange={(e) => setSenha(e.target.value)}
        erro={erros.senha}
        dica="Pelo menos 10 caracteres."
      />
      <p className="text-[13px] text-texto-fraco">
        Ao criar o acesso, você concorda com os{" "}
        <a href="/termos" target="_blank" rel="noopener noreferrer">
          Termos de uso
        </a>{" "}
        e a{" "}
        <a href="/privacidade" target="_blank" rel="noopener noreferrer">
          Política de privacidade
        </a>
        .
      </p>
      <Botao type="submit" carregando={criar.isPending} className="min-h-12">
        {criar.isPending ? "Criando o acesso…" : "Criar acesso e entrar"}
      </Botao>
    </form>
  );
}

function EntrarParaAceitar({ token, email }: { token: string; email: string }) {
  const volta = `/convite?token=${encodeURIComponent(token)}`;
  return (
    <div className="flex flex-col gap-4">
      <Aviso>
        Já existe uma conta com <strong>{email}</strong>. Entre com ela para aceitar o convite.
      </Aviso>
      <LinkBotao href={`/entrar?proximo=${encodeURIComponent(volta)}`}>Entrar</LinkBotao>
    </div>
  );
}

function AceitarComASessao({ token }: { token: string }) {
  const roteador = useRouter();
  const aceitar = useAceitarConvite();
  return (
    <div className="flex flex-col gap-4">
      {aceitar.isError && <Aviso tom="erro">{mensagemParaPessoa(aceitar.error)}</Aviso>}
      <Botao
        carregando={aceitar.isPending}
        className="min-h-12"
        onClick={() => aceitar.mutate(token, { onSuccess: () => roteador.replace("/painel") })}
      >
        {aceitar.isPending ? "Entrando no escritório…" : "Aceitar o convite"}
      </Botao>
    </div>
  );
}

function OutraContaAberta({
  emailDoConvite,
  emailDaSessao,
}: {
  emailDoConvite: string;
  emailDaSessao: string;
}) {
  const sair = useSair();
  return (
    <div className="flex flex-col gap-4">
      <Aviso tom="atencao">
        Este convite é para <strong>{emailDoConvite}</strong>, e você está com a conta{" "}
        <strong>{emailDaSessao}</strong> aberta. Saia dela para continuar.
      </Aviso>
      <Botao variante="secundario" carregando={sair.isPending} onClick={() => sair.mutate()}>
        Sair desta conta
      </Botao>
    </div>
  );
}
