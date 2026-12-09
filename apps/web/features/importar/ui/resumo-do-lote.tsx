import Link from "next/link";
import { MOTIVOS_QUARENTENA, type Lote } from "@/shared/contratos/v1-entrada";
import { ROTULO_DO_MOTIVO } from "@/features/quarentena";
import { Botao } from "@/shared/ui/botao";
import { duracaoDoLote } from "../model/lote";

const numero = (n: number) => n.toLocaleString("pt-BR");

function Numero({
  valor,
  rotulo,
  destaque,
}: {
  valor: number;
  rotulo: string;
  destaque?: "atencao" | "info" | undefined;
}) {
  const fundo =
    destaque === "atencao"
      ? "bg-atencao-fundo text-atencao"
      : destaque === "info"
        ? "bg-info-fundo text-info"
        : "bg-fundo text-texto";
  return (
    <div className={`rounded-bloco px-4 py-3.5 ${fundo}`}>
      <dd className="text-[26px] leading-tight font-semibold">{numero(valor)}</dd>
      <dt className="text-sm">{rotulo}</dt>
    </div>
  );
}

export function ResumoDoLote({ lote, aoEnviarOutro }: { lote: Lote; aoEnviarOutro: () => void }) {
  const duracao = duracaoDoLote(lote);
  const motivos = MOTIVOS_QUARENTENA.filter((m) => (lote.quarentenaPorMotivo[m] ?? 0) > 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Lote concluído</h2>
        {duracao && <span className="font-semibold text-sucesso">em {duracao}</span>}
      </div>

      <dl className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3 tabular-nums">
        <Numero valor={lote.recebidos} rotulo="arquivos recebidos" />
        <Numero valor={lote.lidas} rotulo="notas lidas" />
        <Numero valor={lote.duplicadas} rotulo="repetidas, ignoradas" />
        <Numero
          valor={lote.quarentena}
          rotulo="em quarentena"
          destaque={lote.quarentena > 0 ? "atencao" : undefined}
        />
        <Numero
          valor={lote.clientesNovos}
          rotulo="clientes novos"
          destaque={lote.clientesNovos > 0 ? "info" : undefined}
        />
        <Numero valor={lote.recebidas} rotulo="notas recebidas como destinatário" />
      </dl>

      {motivos.length > 0 && (
        <div className="flex flex-col gap-2 rounded-bloco border border-atencao/40 bg-atencao-fundo px-4 py-3 text-atencao">
          <p className="font-semibold">Na quarentena, por motivo:</p>
          <ul className="list-disc pl-5">
            {motivos.map((m) => (
              <li key={m}>
                {numero(lote.quarentenaPorMotivo[m] ?? 0)} · {ROTULO_DO_MOTIVO[m]}
              </li>
            ))}
          </ul>
          <p>
            <Link href="/configuracoes/conexoes/quarentena" className="font-semibold">
              Abrir a quarentena
            </Link>{" "}
            para liberar ou descartar.
          </p>
        </div>
      )}

      {lote.clientesNovos > 0 && (
        <p className="text-texto-suave">
          O Conforma cadastrou {numero(lote.clientesNovos)}{" "}
          {lote.clientesNovos === 1 ? "cliente novo" : "clientes novos"} pelo CNPJ das notas.{" "}
          <Link href="/clientes">Confira o cadastro em Clientes.</Link>
        </p>
      )}
      {lote.recebidas > 0 && (
        <p className="text-texto-suave">
          {numero(lote.recebidas)}{" "}
          {lote.recebidas === 1
            ? "nota tem o cliente só como destinatário"
            : "notas têm o cliente só como destinatário"}
          . Ficam guardadas, mas não são conferidas por enquanto.
        </p>
      )}

      <div>
        <Botao variante="secundario" onClick={aoEnviarOutro}>
          Enviar outro lote
        </Botao>
      </div>
    </div>
  );
}
