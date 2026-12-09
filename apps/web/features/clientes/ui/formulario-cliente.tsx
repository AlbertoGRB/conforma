"use client";

import { useState, type FormEvent } from "react";
import { cnpjValido, formatarCnpj, normalizarCnpj } from "@conforma/dominio/cnpj";
import { enquadramentoPadrao } from "@conforma/dominio/enquadramento";
import {
  ENQUADRAMENTOS,
  SITUACOES_CLIENTE,
  atualizarClienteEntrada,
  criarClienteEntrada,
  type Cliente,
  type DadosCnpj,
  type Enquadramento,
  type SituacaoCliente,
} from "@/shared/contratos/v1";
import { separarErro, validarComSchema, type ErrosPorCampo } from "@/shared/lib/erros-de-campo";
import { ROTULO_ENQUADRAMENTO, ROTULO_SITUACAO } from "@/shared/lib/rotulos";
import { CampoCnpj } from "@/features/cnpj";
import { useEquipe } from "@/features/equipe";
import { Aviso } from "@/shared/ui/aviso";
import { Botao } from "@/shared/ui/botao";
import { CampoSelecao, CampoTexto } from "@/shared/ui/campo";
import { useAtualizarCliente, useCriarCliente } from "../hooks/use-clientes";

const DIGITO_ERRADO = "Confira o CNPJ: o dígito verificador não bate.";
const DICA_DO_ENQUADRAMENTO =
  "Híbrido é o Simples que recolhe o IBS e a CBS por fora do DAS, opção que começa em 2027. " +
  "Até lá a análise trata os dois Simples do mesmo jeito.";

/**
 * Cadastro de cliente. Sem `cliente` é o "Novo cliente" (digitar o CNPJ preenche o resto);
 * com `cliente` é a edição, em que o CNPJ não muda.
 */
export function FormularioCliente({
  cliente,
  aoSalvar,
  somenteLeitura = false,
}: {
  cliente?: Cliente;
  aoSalvar: (cliente: Cliente) => void;
  somenteLeitura?: boolean;
}) {
  const edicao = cliente !== undefined;
  const equipe = useEquipe();
  const criar = useCriarCliente();
  const atualizar = useAtualizarCliente(cliente?.id ?? "");

  const [cnpj, setCnpj] = useState(cliente ? formatarCnpj(cliente.cnpj) : "");
  const [razaoSocial, setRazaoSocial] = useState(cliente?.razaoSocial ?? "");
  const [nomeFantasia, setNomeFantasia] = useState(cliente?.nomeFantasia ?? "");
  const [enquadramento, setEnquadramento] = useState<Enquadramento | "">(
    cliente?.enquadramento ?? "",
  );
  const [uf, setUf] = useState(cliente?.uf ?? "");
  const [municipioIbge, setMunicipioIbge] = useState(cliente?.municipioIbge ?? "");
  const [situacaoCadastral, setSituacaoCadastral] = useState(cliente?.situacaoCadastral ?? "");
  const [responsavelId, setResponsavelId] = useState(cliente?.responsavel?.usuarioId ?? "");
  const [situacao, setSituacao] = useState<SituacaoCliente>(cliente?.situacao ?? "ativo");
  const [origem, setOrigem] = useState<"manual" | "cnpj">("manual");
  const [erros, setErros] = useState<ErrosPorCampo>({});
  const [geral, setGeral] = useState<string>();
  const [salvo, setSalvo] = useState(false);

  const enviando = criar.isPending || atualizar.isPending;
  const travado = somenteLeitura || enviando;

  function preencherPelaConsulta(empresa: DadosCnpj) {
    setRazaoSocial(empresa.razaoSocial);
    setNomeFantasia(empresa.nomeFantasia ?? "");
    setEnquadramento(empresa.regime ? enquadramentoPadrao(empresa.regime) : "");
    setUf(empresa.uf ?? "");
    setMunicipioIbge(empresa.municipioIbge ?? "");
    setSituacaoCadastral(empresa.situacaoCadastral ?? "");
    setOrigem("cnpj");
    setErros({});
  }

  function falhou(erro: unknown) {
    const separado = separarErro(erro, { duplicado: "cnpj" });
    setErros(separado.campos);
    setGeral(separado.geral);
  }

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    setGeral(undefined);
    setSalvo(false);

    if (edicao) {
      const resultado = validarComSchema(atualizarClienteEntrada, {
        razaoSocial,
        nomeFantasia: nomeFantasia.trim() || null,
        enquadramento: enquadramento || null,
        uf: uf.trim() || null,
        municipioIbge: municipioIbge.trim() || null,
        situacaoCadastral: situacaoCadastral.trim() || null,
        responsavelId: responsavelId || null,
        situacao,
      });
      if (!resultado.ok) return setErros(resultado.erros);
      setErros({});
      atualizar.mutate(resultado.dados, {
        onSuccess: (atualizado) => {
          setSalvo(true);
          aoSalvar(atualizado);
        },
        onError: falhou,
      });
      return;
    }

    const normalizado = normalizarCnpj(cnpj);
    const resultado = validarComSchema(criarClienteEntrada, {
      cnpj: normalizado ?? cnpj,
      razaoSocial,
      nomeFantasia: nomeFantasia.trim() || undefined,
      enquadramento: enquadramento || undefined,
      uf: uf.trim() || undefined,
      municipioIbge: municipioIbge.trim() || undefined,
      situacaoCadastral: situacaoCadastral.trim() || undefined,
      responsavelId: responsavelId || undefined,
      origem,
    });
    const problemas: ErrosPorCampo = resultado.ok ? {} : { ...resultado.erros };
    if (normalizado && !cnpjValido(normalizado)) problemas.cnpj = DIGITO_ERRADO;
    setErros(problemas);
    if (!resultado.ok || Object.keys(problemas).length > 0) return;
    criar.mutate(resultado.dados, { onSuccess: (novo) => aoSalvar(novo), onError: falhou });
  }

  return (
    <form onSubmit={enviar} noValidate className="flex flex-col gap-5">
      {geral && <Aviso tom="erro">{geral}</Aviso>}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          {edicao ? (
            <CampoTexto rotulo="CNPJ" value={cnpj} readOnly className="font-mono" />
          ) : (
            <CampoCnpj
              valor={cnpj}
              aoMudar={setCnpj}
              aoEncontrar={preencherPelaConsulta}
              erro={erros.cnpj}
              desabilitado={enviando}
            />
          )}
        </div>
        <CampoTexto
          rotulo="Razão social"
          value={razaoSocial}
          onChange={(e) => setRazaoSocial(e.target.value)}
          erro={erros.razaoSocial}
          disabled={travado}
        />
        <CampoTexto
          rotulo="Nome fantasia"
          value={nomeFantasia}
          onChange={(e) => setNomeFantasia(e.target.value)}
          erro={erros.nomeFantasia}
          disabled={travado}
        />
        <CampoSelecao
          rotulo="Enquadramento"
          value={enquadramento}
          onChange={(e) => setEnquadramento(e.target.value as Enquadramento | "")}
          erro={erros.enquadramento ?? erros.regime}
          dica={DICA_DO_ENQUADRAMENTO}
          disabled={travado}
        >
          <option value="">Não informado</option>
          {ENQUADRAMENTOS.map((e) => (
            <option key={e} value={e}>
              {ROTULO_ENQUADRAMENTO[e]}
            </option>
          ))}
        </CampoSelecao>
        <CampoTexto
          rotulo="Situação cadastral"
          value={situacaoCadastral}
          onChange={(e) => setSituacaoCadastral(e.target.value)}
          erro={erros.situacaoCadastral}
          disabled={travado}
        />
        <CampoTexto
          rotulo="UF"
          value={uf}
          onChange={(e) => setUf(e.target.value.toUpperCase())}
          erro={erros.uf}
          maxLength={2}
          autoComplete="off"
          disabled={travado}
        />
        <CampoTexto
          rotulo="Código do município (IBGE)"
          value={municipioIbge}
          onChange={(e) => setMunicipioIbge(e.target.value.replace(/\D/g, ""))}
          erro={erros.municipioIbge}
          dica="7 números."
          inputMode="numeric"
          maxLength={7}
          autoComplete="off"
          disabled={travado}
        />
        <CampoSelecao
          rotulo="Responsável"
          value={responsavelId}
          onChange={(e) => setResponsavelId(e.target.value)}
          erro={erros.responsavelId}
          disabled={travado}
        >
          <option value="">Sem responsável</option>
          {equipe.data?.membros.map((m) => (
            <option key={m.usuarioId} value={m.usuarioId}>
              {m.nome}
            </option>
          ))}
        </CampoSelecao>
        {edicao && (
          <CampoSelecao
            rotulo="Situação"
            value={situacao}
            onChange={(e) => setSituacao(e.target.value as SituacaoCliente)}
            erro={erros.situacao}
            disabled={travado}
          >
            {SITUACOES_CLIENTE.map((s) => (
              <option key={s} value={s}>
                {ROTULO_SITUACAO[s]}
              </option>
            ))}
          </CampoSelecao>
        )}
      </div>

      {!somenteLeitura && (
        <div className="flex flex-wrap items-center gap-4">
          <Botao type="submit" carregando={enviando} className="min-h-12">
            {edicao
              ? enviando
                ? "Salvando…"
                : "Salvar alterações"
              : enviando
                ? "Cadastrando…"
                : "Cadastrar cliente"}
          </Botao>
          {salvo && (
            <span role="status" className="font-semibold text-sucesso">
              Alterações salvas
            </span>
          )}
        </div>
      )}
    </form>
  );
}
