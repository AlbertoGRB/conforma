"use client";

import { useState } from "react";
import type { ItemComparado } from "@conforma/dominio/analise";
import type { AnaliseDaNota } from "@/shared/contratos/v1-analise";
import type { DadosDaNota } from "@/shared/contratos/v1-aviso";
import { decimaisDiferem, formatarNumero } from "@/shared/lib/formatar-decimal";
import { Botao } from "@/shared/ui/botao";
import { Bloco } from "@/shared/ui/cabecalho-de-pagina";
import { Tabela, Td, Th } from "@/shared/ui/tabela";
import { divergencias, formatarNcm, ROTULO_DA_LINHA, situacaoDaLinha } from "../model/rotulos";

const DE_EM_DE = 50;

function Valor({ valor, diverge }: { valor: string | null; diverge: boolean }) {
  return (
    <span className={diverge ? "font-semibold text-erro" : undefined}>
      {diverge && <span className="sr-only">diverge: </span>}
      {formatarNumero(valor)}
    </span>
  );
}

function LinhaDoItem({
  item,
  dados,
  aoVerMemoria,
}: {
  item: ItemComparado;
  dados: DadosDaNota["itens"][number] | undefined;
  aoVerMemoria: (n: number) => void;
}) {
  const diverge = divergencias(item);
  const situacao = situacaoDaLinha(item);
  const d = item.declarado;
  const m = item.motor;
  return (
    <tr>
      <Td className="min-w-48">
        <span className="font-semibold">{item.n}.</span> {dados?.descricao ?? "Item"}
        {dados?.ncm && (
          <span className="block text-sm text-texto-fraco">NCM {formatarNcm(dados.ncm)}</span>
        )}
        {dados?.nbs && <span className="block text-sm text-texto-fraco">NBS {dados.nbs}</span>}
      </Td>
      <Td className="text-sm">
        {dados?.cst ? (
          <>
            CST {dados.cst}
            <span className="block text-texto-fraco">
              {dados.cClassTrib ?? "Sem classificação"}
            </span>
          </>
        ) : (
          <span className="text-texto-fraco">Não informada</span>
        )}
      </Td>
      <Td className="text-right">{formatarNumero(d?.baseCalculo ?? m?.baseCalculo ?? null)}</Td>
      <Td className="text-right">
        <Valor valor={d?.cbs?.valor ?? null} diverge={diverge.cbs} />
      </Td>
      <Td className="text-right">
        <Valor valor={m?.cbs?.valor ?? null} diverge={diverge.cbs} />
      </Td>
      <Td className="text-right">
        <Valor valor={d?.ibs?.valor ?? null} diverge={diverge.ibs} />
      </Td>
      <Td className="text-right">
        <Valor valor={m?.ibs?.valor ?? null} diverge={diverge.ibs} />
      </Td>
      <Td>
        <span className={situacao === "diverge" ? "font-semibold text-erro" : undefined}>
          {ROTULO_DA_LINHA[situacao]}
        </span>
      </Td>
      <Td>
        <Botao
          variante="texto"
          aria-label={`Ver memória do item ${item.n}`}
          onClick={() => aoVerMemoria(item.n)}
        >
          Ver memória
        </Botao>
      </Td>
    </tr>
  );
}

export function ComparacaoDosItens({
  itens,
  totais,
  dados,
}: {
  itens: ItemComparado[];
  totais: AnaliseDaNota["totais"];
  dados: DadosDaNota | undefined;
}) {
  const [visiveis, setVisiveis] = useState(DE_EM_DE);
  const [memoria, setMemoria] = useState<number | null>(null);
  const porNumero = new Map(dados?.itens.map((i) => [i.n, i]));
  const mostrados = itens.slice(0, visiveis);
  const aberto = itens.find((i) => i.n === memoria);
  const motor = totais.motor;

  const linhaDoTotal = (rotulo: string, campo: "vCBS" | "vIBS") => {
    const declarado = totais.declarado[campo];
    const doMotor = motor?.[campo] ?? null;
    const diverge = motor !== null && decimaisDiferem(declarado, doMotor);
    return (
      <tr key={campo}>
        <Td>{rotulo}</Td>
        <Td className="text-right">{formatarNumero(declarado)}</Td>
        <Td className="text-right">
          {motor ? <Valor valor={doMotor} diverge={diverge} /> : "Não apurado"}
        </Td>
        <Td>
          <span className={diverge ? "font-semibold text-erro" : undefined}>
            {!motor ? "Não apurado" : diverge ? "Diverge" : "Confere"}
          </span>
        </Td>
      </tr>
    );
  };

  return (
    <Bloco aria-labelledby="titulo-comparacao" className="flex flex-col gap-4">
      <h2 id="titulo-comparacao" className="text-xl font-semibold">
        Declarado na nota e recalculado pelo motor oficial
      </h2>
      {itens.length === 0 ? (
        <p className="text-texto-suave">Esta nota não tem itens para comparar.</p>
      ) : (
        <>
          <Tabela
            legenda="Declarado na nota e recalculado pelo motor oficial, item a item, valores em R$"
            larguraMinima={960}
          >
            <thead>
              <tr>
                <Th>Item</Th>
                <Th>Classificação</Th>
                <Th className="text-right">Base</Th>
                <Th className="text-right">CBS declarada</Th>
                <Th className="text-right">CBS motor</Th>
                <Th className="text-right">IBS declarado</Th>
                <Th className="text-right">IBS motor</Th>
                <Th>Situação</Th>
                <Th>
                  <span className="sr-only">Memória de cálculo</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {mostrados.map((item) => (
                <LinhaDoItem
                  key={item.n}
                  item={item}
                  dados={porNumero.get(item.n)}
                  aoVerMemoria={setMemoria}
                />
              ))}
            </tbody>
          </Tabela>
          <div className="flex flex-wrap items-center gap-3">
            <p role="status" className="text-sm text-texto-suave">
              {`Mostrando ${mostrados.length} de ${itens.length} itens`}
            </p>
            {visiveis < itens.length && (
              <Botao variante="secundario" onClick={() => setVisiveis((v) => v + DE_EM_DE)}>
                {`Mostrar mais ${Math.min(DE_EM_DE, itens.length - visiveis)} itens`}
              </Botao>
            )}
          </div>
        </>
      )}

      {aberto && (
        <section
          aria-label={`Memória de cálculo do item ${aberto.n}`}
          className="flex flex-col gap-2 rounded-bloco border border-primaria-borda bg-primaria-clara p-4"
        >
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-semibold">Memória de cálculo do item {aberto.n}</h3>
            <Botao variante="texto" onClick={() => setMemoria(null)}>
              Fechar
            </Botao>
          </div>
          {aberto.memoriaDeCalculo == null ? (
            <p className="text-texto-suave">
              Sem memória para este item. Ela só vem para item com pendência ou não apurado.
            </p>
          ) : (
            <pre
              tabIndex={0}
              className="max-h-80 overflow-auto rounded-campo bg-superficie p-3 font-mono text-sm"
            >
              {JSON.stringify(aberto.memoriaDeCalculo, null, 2)}
            </pre>
          )}
        </section>
      )}

      <Tabela legenda="Totais da nota, declarado e recalculado, valores em R$" larguraMinima={480}>
        <thead>
          <tr>
            <Th>Total da nota</Th>
            <Th className="text-right">Declarado</Th>
            <Th className="text-right">Motor</Th>
            <Th>Situação</Th>
          </tr>
        </thead>
        <tbody>
          {linhaDoTotal("CBS", "vCBS")}
          {linhaDoTotal("IBS", "vIBS")}
        </tbody>
      </Tabela>
    </Bloco>
  );
}
