"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { cnpjValido, normalizarCnpj } from "@conforma/dominio/cnpj";
import {
  DOCUMENTOS_DE_ACEITE,
  criarEscritorioEntrada,
  type DadosCnpj,
  type Eu,
} from "@/shared/contratos/v1";
import { separarErro, validarComSchema, type ErrosPorCampo } from "@/shared/lib/erros-de-campo";
import { CampoCnpj } from "@/features/cnpj";
import { atualizarEscritorio, enviarLogo } from "../api/escritorio";
import { Aviso } from "@/shared/ui/aviso";
import { Botao } from "@/shared/ui/botao";
import { CampoMarcacao, CampoTexto } from "@/shared/ui/campo";
import { useCriarEscritorio } from "../hooks/use-escritorio";
import { VERSAO_DOS_DOCUMENTOS, type Documento } from "../model/documentos";
import { CampoLogo } from "./campo-logo";
import { SeletorDeCor } from "./seletor-de-cor";

const ACEITE_PENDENTE = "Aceite para continuar.";

const TEXTO_DO_DOCUMENTO: Record<Documento, { antes: string; link: string; href: string }> = {
  termos: { antes: "Li e aceito os", link: "Termos de uso", href: "/termos" },
  privacidade: { antes: "Li e aceito a", link: "Política de privacidade", href: "/privacidade" },
  dpa: {
    antes: "Li e aceito o",
    link: "contrato de tratamento de dados (DPA)",
    href: "/dpa",
  },
};

export function FormularioBoasVindas({ eu }: { eu: Eu }) {
  const roteador = useRouter();
  const criar = useCriarEscritorio();

  const [cnpj, setCnpj] = useState("");
  const [nome, setNome] = useState("");
  const [nomeFantasia, setNomeFantasia] = useState("");
  const [nomeExibicao, setNomeExibicao] = useState(eu.usuario.nome);
  const [cor, setCor] = useState<string | null>(null);
  const [logo, setLogo] = useState<File | null>(null);
  const [aceitos, setAceitos] = useState<Record<Documento, boolean>>({
    termos: false,
    privacidade: false,
    dpa: false,
  });
  const [criado, setCriado] = useState(false);
  const [erros, setErros] = useState<ErrosPorCampo>({});
  const [geral, setGeral] = useState<string>();

  function preencherPelaConsulta(empresa: DadosCnpj) {
    setNome(empresa.razaoSocial);
    setNomeFantasia(empresa.nomeFantasia ?? "");
  }

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    setGeral(undefined);
    if (criado) return enviarSoOLogo();

    const normalizado = normalizarCnpj(cnpj);
    const resultado = validarComSchema(criarEscritorioEntrada, {
      cnpj: normalizado ?? cnpj,
      nome,
      nomeFantasia: nomeFantasia.trim() || undefined,
      nomeExibicao,
      aceites: DOCUMENTOS_DE_ACEITE.map((documento) => ({
        documento,
        versao: VERSAO_DOS_DOCUMENTOS,
      })),
    });
    const problemas: ErrosPorCampo = resultado.ok ? {} : { ...resultado.erros };
    if (!normalizado || !cnpjValido(normalizado)) {
      problemas.cnpj = "Confira o CNPJ: o dígito verificador não bate.";
    }
    for (const documento of DOCUMENTOS_DE_ACEITE) {
      if (!aceitos[documento]) problemas[`aceite-${documento}`] = ACEITE_PENDENTE;
    }
    delete problemas.aceites;
    setErros(problemas);
    if (!resultado.ok || Object.keys(problemas).length > 0) return;

    try {
      await criar.mutateAsync(resultado.dados);
    } catch (erro) {
      const separado = separarErro(erro, {
        duplicado: "cnpj",
        mensagemDuplicado: "Já existe um escritório com este CNPJ.",
      });
      setErros(separado.campos);
      setGeral(separado.geral);
      return;
    }

    setCriado(true);
    // Cor e logo são opcionais: se falharem, o escritório já existe e dá para ajustar em Configurações.
    const [, resultadoDoLogo] = await Promise.allSettled([
      cor ? atualizarEscritorio({ corMarca: cor }) : undefined,
      logo ? enviarLogo(logo) : undefined,
    ]);
    if (resultadoDoLogo.status === "rejected") return mostrarFalhaDoLogo(resultadoDoLogo.reason);
    roteador.replace("/painel");
  }

  /** O escritório já existe: a pessoa vê o erro do logo no campo e escolhe outro arquivo ou segue sem. */
  function mostrarFalhaDoLogo(erro: unknown) {
    const separado = separarErro(erro);
    setErros({
      arquivo: separado.campos.arquivo ?? separado.geral ?? "Não foi possível enviar o logo.",
    });
    setLogo(null);
  }

  async function enviarSoOLogo() {
    setErros({});
    if (logo) {
      try {
        await enviarLogo(logo);
      } catch (erro) {
        return mostrarFalhaDoLogo(erro);
      }
    }
    roteador.replace("/painel");
  }

  return (
    <form onSubmit={enviar} noValidate className="flex flex-col gap-6">
      {geral && <Aviso tom="erro">{geral}</Aviso>}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <CampoCnpj
            rotulo="CNPJ do escritório"
            valor={cnpj}
            aoMudar={setCnpj}
            aoEncontrar={preencherPelaConsulta}
            erro={erros.cnpj}
          />
        </div>
        <CampoTexto
          rotulo="Razão social"
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          erro={erros.nome}
        />
        <CampoTexto
          rotulo="Nome fantasia"
          value={nomeFantasia}
          onChange={(e) => setNomeFantasia(e.target.value)}
          erro={erros.nomeFantasia}
          dica="Aparece no relatório que o seu cliente recebe."
        />
        <CampoTexto
          rotulo="Seu nome na equipe"
          value={nomeExibicao}
          onChange={(e) => setNomeExibicao(e.target.value)}
          erro={erros.nomeExibicao}
        />
      </div>

      <SeletorDeCor valor={cor} aoEscolher={setCor} />
      <CampoLogo nome={nomeFantasia || nome} cor={cor} erro={erros.arquivo} aoEscolher={setLogo} />

      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-sm font-semibold">Antes de começar</legend>
        {DOCUMENTOS_DE_ACEITE.map((documento) => {
          const texto = TEXTO_DO_DOCUMENTO[documento];
          return (
            <CampoMarcacao
              key={documento}
              checked={aceitos[documento]}
              onChange={(e) => setAceitos((a) => ({ ...a, [documento]: e.target.checked }))}
              erro={erros[`aceite-${documento}`]}
              rotulo={
                <>
                  {texto.antes}{" "}
                  <a href={texto.href} target="_blank" rel="noopener noreferrer">
                    {texto.link}
                  </a>
                </>
              }
            />
          );
        })}
      </fieldset>

      <Botao type="submit" carregando={criar.isPending} className="min-h-12 self-start">
        {criar.isPending
          ? "Criando o escritório…"
          : criado
            ? logo
              ? "Enviar o logo e continuar"
              : "Continuar sem o logo"
            : "Criar escritório"}
      </Botao>
    </form>
  );
}
