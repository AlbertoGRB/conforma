"use client";

import { useState } from "react";
import {
  rotuloDaCompetencia,
  textoDoErroDaAnalise,
  useAcessoDeEscrita,
  useCatalogo,
  useReanalisar,
  useSalvarSimples,
  useSimplesDoCliente,
} from "@/features/analise";
import { Aviso } from "@/shared/ui/aviso";
import { Botao } from "@/shared/ui/botao";
import { CampoSelecao, CampoTexto } from "@/shared/ui/campo";
import { Carregando, EstadoErro } from "@/shared/ui/estados";
import {
  pontoParaVirgula,
  validarSimples,
  type ErrosDoSimples,
  type LinhaDeAliquota,
} from "../model/simples";

type Inicio = { atividade: string; linhas: LinhaDeAliquota[] };

export function SimplesDoCliente({ clienteId }: { clienteId: string }) {
  const simples = useSimplesDoCliente(clienteId);
  if (simples.isPending) return <Carregando texto="Carregando o Simples…" />;
  if (simples.isError)
    return (
      <EstadoErro
        mensagem={textoDoErroDaAnalise(simples.error)}
        aoTentarDeNovo={() => simples.refetch()}
      />
    );
  return (
    <Formulario
      clienteId={clienteId}
      inicio={{
        atividade: simples.data.cAtivSN ?? "",
        linhas: simples.data.aliquotas.map((a) => ({
          competencia: a.competencia,
          pIBS: pontoParaVirgula(a.pIBS),
          pCBS: pontoParaVirgula(a.pCBS),
        })),
      }}
    />
  );
}

function Formulario({ clienteId, inicio }: { clienteId: string; inicio: Inicio }) {
  const acesso = useAcessoDeEscrita();
  const catalogo = useCatalogo();
  const salvar = useSalvarSimples(clienteId);
  const reanalisar = useReanalisar();
  const [atividade, setAtividade] = useState(inicio.atividade);
  const [linhas, setLinhas] = useState(inicio.linhas);
  const [erros, setErros] = useState<ErrosDoSimples>({ linhas: {} });
  const [salvou, setSalvou] = useState(false);
  const [competencia, setCompetencia] = useState("");
  const editavel = acesso.podeEscrever && !acesso.contaSuspensa;
  const atividades = catalogo.data?.atividadesSimples ?? [];

  function mudarLinha(i: number, campo: keyof LinhaDeAliquota, valor: string) {
    setLinhas((l) => l.map((x, j) => (j === i ? { ...x, [campo]: valor } : x)));
    setSalvou(false);
  }

  function aoSalvar(e: React.FormEvent) {
    e.preventDefault();
    const { corpo, erros: novos } = validarSimples(atividade, linhas);
    setErros(novos);
    if (!corpo) return;
    salvar.mutate(corpo, {
      onSuccess: () => {
        setSalvou(true);
        setCompetencia(linhas[linhas.length - 1]?.competencia ?? "");
      },
    });
  }

  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <p>
        O Conforma só confere o IBS e a CBS de uma nota do Simples quando sabe a atividade do
        cliente e a alíquota efetiva do mês. A alíquota vem do PGDAS-D, que você já tem.
      </p>
      {!acesso.podeEscrever && <p className="text-texto-suave">O seu acesso é só de leitura.</p>}
      {acesso.contaSuspensa && (
        <p className="text-texto-suave">
          A conta está só para leitura. Veja o motivo em Configurações, na aba Plano.
        </p>
      )}

      <form onSubmit={aoSalvar} className="flex flex-col gap-5" noValidate>
        {atividades.length > 0 ? (
          <CampoSelecao
            rotulo="Atividade"
            value={atividade}
            disabled={!editavel}
            onChange={(e) => setAtividade(e.target.value)}
            erro={erros.atividade}
          >
            <option value="">Não informada</option>
            {atividades.map((a) => (
              <option key={a.cAtivSN} value={a.cAtivSN}>
                {a.cAtivSN} · {a.nome}
              </option>
            ))}
          </CampoSelecao>
        ) : (
          <CampoTexto
            rotulo="Atividade (dois dígitos)"
            value={atividade}
            readOnly={!editavel}
            inputMode="numeric"
            maxLength={2}
            dica="O código de dois dígitos da atividade do Simples, como no PGDAS-D."
            onChange={(e) => {
              setAtividade(e.target.value.replace(/\D/g, ""));
              setSalvou(false);
            }}
            erro={erros.atividade}
          />
        )}

        <fieldset className="flex flex-col gap-3 border-0 p-0">
          <legend className="mb-1 font-semibold">Alíquotas por competência</legend>
          {linhas.length === 0 && <p className="text-texto-suave">Nenhuma alíquota informada.</p>}
          {linhas.map((l, i) => (
            <div key={i} className="grid gap-3 sm:grid-cols-3">
              <CampoTexto
                rotulo={`Competência ${i + 1}`}
                value={l.competencia}
                readOnly={!editavel}
                placeholder="2026-11"
                onChange={(e) => mudarLinha(i, "competencia", e.target.value)}
                erro={erros.linhas[i]?.competencia}
              />
              <CampoTexto
                rotulo={`IBS (%) ${i + 1}`}
                value={l.pIBS}
                readOnly={!editavel}
                inputMode="decimal"
                onChange={(e) => mudarLinha(i, "pIBS", e.target.value)}
                erro={erros.linhas[i]?.pIBS}
              />
              <CampoTexto
                rotulo={`CBS (%) ${i + 1}`}
                value={l.pCBS}
                readOnly={!editavel}
                inputMode="decimal"
                onChange={(e) => mudarLinha(i, "pCBS", e.target.value)}
                erro={erros.linhas[i]?.pCBS}
              />
            </div>
          ))}
          {editavel && (
            <div>
              <Botao
                variante="secundario"
                disabled={linhas.length >= 36}
                onClick={() => {
                  setLinhas((l) => [...l, { competencia: "", pIBS: "", pCBS: "" }]);
                  setSalvou(false);
                }}
              >
                Adicionar competência
              </Botao>
            </div>
          )}
          {erros.geral && (
            <p role="alert" className="font-semibold text-erro">
              {erros.geral}
            </p>
          )}
        </fieldset>

        {salvar.isError && (
          <p role="alert" className="font-semibold text-erro">
            {textoDoErroDaAnalise(salvar.error)}
          </p>
        )}
        {editavel && (
          <div>
            <Botao type="submit" carregando={salvar.isPending}>
              Salvar
            </Botao>
          </div>
        )}
      </form>

      {salvou && (
        <Aviso tom="sucesso" titulo="Simples salvo">
          <p>As notas do Simples só são conferidas de novo quando você pedir.</p>
          {editavel && (
            <div className="mt-3 flex flex-wrap items-end gap-3">
              <CampoSelecao
                rotulo="Competência"
                value={competencia}
                onChange={(e) => setCompetencia(e.target.value)}
              >
                <option value="">Todas</option>
                {linhas.map((l) => (
                  <option key={l.competencia} value={l.competencia}>
                    {rotuloDaCompetencia(l.competencia)}
                  </option>
                ))}
              </CampoSelecao>
              <Botao
                carregando={reanalisar.isPending}
                onClick={() =>
                  reanalisar.mutate({
                    tipo: "cliente",
                    clienteId,
                    ...(competencia ? { competencia } : {}),
                  })
                }
              >
                Conferir as notas de novo
              </Botao>
            </div>
          )}
          {reanalisar.isSuccess && (
            <p className="mt-2 font-semibold">
              {reanalisar.data.enfileiradas === 1
                ? "1 nota foi enviada para conferir"
                : `${reanalisar.data.enfileiradas} notas foram enviadas para conferir`}
            </p>
          )}
          {reanalisar.isError && (
            <p role="alert" className="mt-2 font-semibold text-erro">
              {textoDoErroDaAnalise(reanalisar.error)}
            </p>
          )}
        </Aviso>
      )}
    </div>
  );
}
