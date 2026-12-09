"use client";

import { formatarCnpj } from "@conforma/dominio/cnpj";
import { formatarCompetencia } from "@conforma/dominio/relatorio";
import { useState, type FormEvent } from "react";
import { competenciaPadrao, SeloDoFechamento } from "@/features/analise";
import { useCliente, useClientes } from "@/features/clientes";
import {
  LINGUAGENS,
  SECOES_DO_RELATORIO,
  type SecaoDoRelatorio,
  type LinguagemDoRelatorio,
} from "../model/tipos";
import { mensagemDoRelatorio } from "../model/mensagens";
import { competenciasParaEscolher, type ParametrosDaUrl } from "../model/parametros";
import { useCriarRelatorio } from "../hooks/use-relatorios";
import { Botao } from "@/shared/ui/botao";
import { CampoMarcacao, CampoSelecao, CampoTexto } from "@/shared/ui/campo";
import { Carregando, EstadoErro } from "@/shared/ui/estados";

const ROTULO_LINGUAGEM: Record<LinguagemDoRelatorio, string> = {
  dono: "Para o dono da empresa (texto simples)",
  fiscal: "Para o fiscal (com códigos e severidade do catálogo)",
};

const ROTULO_SECAO: Record<SecaoDoRelatorio, string> = {
  resumo: "Resumo (sempre entra)",
  valor_em_jogo: "Valor em jogo",
  pendencias: "Pendências",
  anexo_de_notas: "Anexo com as notas que têm pendência",
};

export function FormularioDoRelatorio({
  inicial,
  hoje,
  aoAbrir,
}: {
  inicial: ParametrosDaUrl;
  hoje: Date;
  aoAbrir: (id: string, jaExistia: boolean) => void;
}) {
  const [busca, setBusca] = useState("");
  const [clienteId, setClienteId] = useState(inicial.clienteId ?? "");
  const [competencia, setCompetencia] = useState(inicial.competencia ?? competenciaPadrao(hoje));
  const [linguagem, setLinguagem] = useState<LinguagemDoRelatorio>("dono");
  const [secoes, setSecoes] = useState<SecaoDoRelatorio[]>([
    "resumo",
    "valor_em_jogo",
    "pendencias",
  ]);
  const [erroDeCampo, setErroDeCampo] = useState<string | undefined>();

  const termo = busca.trim();
  const clientes = useClientes({ pagina: 1, situacao: "ativo", ...(termo ? { q: termo } : {}) });
  // O cliente que veio pela URL precisa aparecer mesmo fora da primeira página da lista.
  const doUrl = useCliente(inicial.clienteId ?? "", inicial.clienteId !== undefined);
  const criar = useCriarRelatorio();

  const lista = clientes.data?.dados ?? [];
  const opcoes =
    doUrl.data && !lista.some((c) => c.id === doUrl.data.id) ? [doUrl.data, ...lista] : lista;

  function alternar(secao: SecaoDoRelatorio) {
    setSecoes((atuais) =>
      atuais.includes(secao) ? atuais.filter((s) => s !== secao) : [...atuais, secao],
    );
  }

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (!clienteId) {
      setErroDeCampo("Escolha o cliente.");
      return;
    }
    setErroDeCampo(undefined);
    criar.mutate(
      {
        clienteId,
        competencia,
        linguagem,
        secoes: SECOES_DO_RELATORIO.filter((s) => secoes.includes(s)),
      },
      { onSuccess: ({ relatorio, jaExistia }) => aoAbrir(relatorio.id, jaExistia) },
    );
  }

  return (
    <form onSubmit={enviar} noValidate className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <CampoTexto
          rotulo="Buscar cliente"
          type="search"
          placeholder="Nome ou CNPJ"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          autoComplete="off"
        />
        <CampoSelecao
          rotulo="Competência"
          value={competencia}
          onChange={(e) => setCompetencia(e.target.value)}
        >
          {competenciasParaEscolher(hoje, 18, inicial.competencia).map((c) => (
            <option key={c} value={c}>
              {formatarCompetencia(c)}
            </option>
          ))}
        </CampoSelecao>
        <SeloDoFechamento competencia={competencia} aoMudar={setCompetencia} agora={hoje} />
      </div>

      {clientes.isPending ? (
        <Carregando texto="Carregando os clientes…" />
      ) : clientes.isError ? (
        <EstadoErro
          mensagem={mensagemDoRelatorio(clientes.error)}
          aoTentarDeNovo={() => clientes.refetch()}
        />
      ) : opcoes.length === 0 ? (
        <p role="status" className="text-texto-suave">
          {termo
            ? "Nenhum cliente ativo com esse nome ou CNPJ. Tente outro termo."
            : "Nenhum cliente ativo cadastrado ainda. Cadastre um cliente para gerar o relatório."}
        </p>
      ) : (
        <CampoSelecao
          rotulo="Cliente"
          value={clienteId}
          erro={erroDeCampo}
          onChange={(e) => setClienteId(e.target.value)}
        >
          <option value="">Escolha o cliente</option>
          {opcoes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.razaoSocial} · {formatarCnpj(c.cnpj)}
            </option>
          ))}
        </CampoSelecao>
      )}

      <fieldset className="flex flex-col gap-1">
        <legend className="text-sm font-semibold">Linguagem</legend>
        {LINGUAGENS.map((l) => (
          <label key={l} className="flex min-h-11 items-center gap-3">
            <input
              type="radio"
              name="linguagem"
              value={l}
              checked={linguagem === l}
              onChange={() => setLinguagem(l)}
              className="size-5 accent-primaria"
            />
            {ROTULO_LINGUAGEM[l]}
          </label>
        ))}
      </fieldset>

      <fieldset className="flex flex-col gap-1">
        <legend className="text-sm font-semibold">O que entra no relatório</legend>
        {SECOES_DO_RELATORIO.map((s) => (
          <CampoMarcacao
            key={s}
            rotulo={ROTULO_SECAO[s]}
            checked={secoes.includes(s)}
            disabled={s === "resumo"}
            onChange={() => alternar(s)}
          />
        ))}
      </fieldset>

      {criar.isError && (
        <p role="alert" className="font-semibold text-erro">
          {mensagemDoRelatorio(criar.error)}
        </p>
      )}

      <div>
        <Botao type="submit" carregando={criar.isPending}>
          {criar.isPending ? "Criando o rascunho…" : "Criar rascunho"}
        </Botao>
      </div>
    </form>
  );
}
