"use client";

import { useState, type FormEvent } from "react";
import { atualizarEscritorioEntrada, type Escritorio } from "@/shared/contratos/v1";
import { formatarCnpj } from "@conforma/dominio/cnpj";
import { mensagemParaPessoa } from "@/shared/lib/chamar-api";
import { separarErro, validarComSchema, type ErrosPorCampo } from "@/shared/lib/erros-de-campo";
import { useEu } from "@/features/sessao";
import { Aviso } from "@/shared/ui/aviso";
import { Botao } from "@/shared/ui/botao";
import { Bloco } from "@/shared/ui/cabecalho-de-pagina";
import { CampoTexto } from "@/shared/ui/campo";
import { Carregando, EstadoErro } from "@/shared/ui/estados";
import { ExportarDados } from "@/features/exportacao";
import { Avatar } from "@/shared/ui/marca";
import { useAtualizarEscritorio, useEnviarLogo, useEscritorio } from "../hooks/use-escritorio";
import { CampoLogo } from "./campo-logo";
import { SeletorDeCor } from "./seletor-de-cor";

export function ConfiguracoesDoEscritorio() {
  const escritorio = useEscritorio();
  const eu = useEu();

  if (escritorio.isPending) return <Carregando texto="Carregando o escritório…" />;
  if (escritorio.isError) {
    return (
      <EstadoErro
        mensagem={mensagemParaPessoa(escritorio.error)}
        aoTentarDeNovo={() => escritorio.refetch()}
      />
    );
  }
  return (
    <FormularioDoEscritorio escritorio={escritorio.data} souDono={eu.data?.papel === "dono"} />
  );
}

function FormularioDoEscritorio({
  escritorio,
  souDono,
}: {
  escritorio: Escritorio;
  souDono: boolean;
}) {
  const atualizar = useAtualizarEscritorio();
  const trocarLogo = useEnviarLogo();

  const [nome, setNome] = useState(escritorio.nome);
  const [nomeFantasia, setNomeFantasia] = useState(escritorio.nomeFantasia ?? "");
  const [emailContato, setEmailContato] = useState(escritorio.emailContato ?? "");
  const [cor, setCor] = useState<string | null>(escritorio.corMarca);
  const [logo, setLogo] = useState<File | null>(null);
  const [erros, setErros] = useState<ErrosPorCampo>({});
  const [geral, setGeral] = useState<string>();
  const [salvo, setSalvo] = useState(false);

  const enviando = atualizar.isPending || trocarLogo.isPending;

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    setGeral(undefined);
    setSalvo(false);
    const resultado = validarComSchema(atualizarEscritorioEntrada, {
      nome,
      nomeFantasia: nomeFantasia.trim() || null,
      emailContato: emailContato.trim() || null,
      corMarca: cor,
    });
    if (!resultado.ok) return setErros(resultado.erros);
    setErros({});
    try {
      await atualizar.mutateAsync(resultado.dados);
      if (logo) await trocarLogo.mutateAsync(logo);
      setLogo(null);
      setSalvo(true);
    } catch (erro) {
      const separado = separarErro(erro);
      setErros(separado.campos);
      setGeral(separado.geral);
    }
  }

  const nomeNoRelatorio = nomeFantasia || nome;

  return (
    <div className="flex flex-col gap-5">
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Bloco aria-label="Dados do escritório">
          <form onSubmit={salvar} noValidate className="flex flex-col gap-5">
            {!souDono && <Aviso>Só quem é dono do escritório pode alterar estes dados.</Aviso>}
            {geral && <Aviso tom="erro">{geral}</Aviso>}
            <div className="grid gap-4 sm:grid-cols-2">
              <CampoTexto
                rotulo="Razão social"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                erro={erros.nome}
                disabled={!souDono}
              />
              <CampoTexto
                rotulo="Nome no relatório"
                value={nomeFantasia}
                onChange={(e) => setNomeFantasia(e.target.value)}
                erro={erros.nomeFantasia}
                dica="Sem nome fantasia, usamos a razão social."
                disabled={!souDono}
              />
              <CampoTexto
                rotulo="CNPJ"
                value={formatarCnpj(escritorio.cnpj)}
                readOnly
                className="font-mono"
              />
              <CampoTexto
                rotulo="E-mail de resposta do relatório"
                type="email"
                value={emailContato}
                onChange={(e) => setEmailContato(e.target.value)}
                erro={erros.emailContato}
                disabled={!souDono}
              />
            </div>
            <SeletorDeCor valor={cor} aoEscolher={setCor} desabilitado={!souDono} />
            <CampoLogo
              nome={nomeNoRelatorio}
              logoUrl={escritorio.logoUrl}
              cor={cor}
              erro={erros.arquivo}
              aoEscolher={setLogo}
              desabilitado={!souDono}
            />
            {souDono && (
              <div className="flex flex-wrap items-center gap-4">
                <Botao type="submit" carregando={enviando}>
                  {enviando ? "Salvando…" : "Salvar"}
                </Botao>
                {salvo && (
                  <span role="status" className="font-semibold text-sucesso">
                    Alterações salvas
                  </span>
                )}
              </div>
            )}
          </form>
        </Bloco>

        <Bloco aria-label="Como fica no relatório" className="flex flex-col gap-3 bg-fundo">
          <p className="text-sm font-semibold text-texto-suave">Como fica no relatório</p>
          <div className="flex flex-col gap-3 rounded-bloco border border-borda bg-superficie p-4">
            <div className="flex items-center gap-3">
              <Avatar nome={nomeNoRelatorio} cor={cor} quadrado tamanho={40} />
              <span className="font-semibold">{nomeNoRelatorio}</span>
            </div>
            <div
              className="h-1.5 rounded-full"
              style={{ background: cor ?? "var(--color-primaria)" }}
            />
            <p className="text-sm text-texto-suave">Saúde fiscal das suas notas</p>
          </div>
        </Bloco>
      </div>
      {souDono && <ExportarDados />}
    </div>
  );
}
