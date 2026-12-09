import { formatarCnpj } from "@conforma/dominio/cnpj";
import type { DadosDaNota } from "@/shared/contratos/v1-aviso";
import { formatarNumero } from "@/shared/lib/formatar-decimal";
import { Bloco } from "@/shared/ui/cabecalho-de-pagina";

const ROTULO_REGIME: Record<DadosDaNota["emitente"]["regime"], string> = {
  simples: "Simples Nacional",
  normal: "Regime normal",
  mei: "MEI",
  nao_informado: "Regime não informado",
};

function Linha({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-sm font-semibold text-texto-suave">{rotulo}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function lugar(uf: string | null, ibge: string | null): string {
  if (!uf && !ibge) return "Local não informado";
  return [uf, ibge ? `município IBGE ${ibge}` : null].filter(Boolean).join(", ");
}

export function DadosDaNotaBloco({ dados }: { dados: DadosDaNota }) {
  const { emitente, destinatario, nfse } = dados;
  return (
    <Bloco aria-labelledby="titulo-dados" className="flex flex-col gap-4">
      <h2 id="titulo-dados" className="text-xl font-semibold">
        Dados da nota
      </h2>
      <dl className="grid gap-4 sm:grid-cols-2">
        <Linha rotulo="Emitente">
          <span className="block">{emitente.razaoSocial}</span>
          <span className="block font-mono text-sm">{formatarCnpj(emitente.cnpj)}</span>
          <span className="block text-sm text-texto-suave">
            {ROTULO_REGIME[emitente.regime]} · {lugar(emitente.uf, emitente.municipioIbge)}
          </span>
        </Linha>
        <Linha rotulo="Destinatário">
          {destinatario.tipo === "cnpj" && destinatario.cnpj && (
            <span className="block font-mono text-sm">{formatarCnpj(destinatario.cnpj)}</span>
          )}
          {destinatario.tipo === "cpf" && <span className="block">Pessoa física</span>}
          {destinatario.tipo === "exterior" && <span className="block">Exterior</span>}
          {destinatario.tipo === "ausente" && (
            <span className="block">Sem destinatário na nota</span>
          )}
          <span className="block text-sm text-texto-suave">
            {lugar(destinatario.uf, destinatario.municipioIbge)}
          </span>
        </Linha>
        <Linha rotulo="Ambiente">
          {dados.ambiente === "producao" ? "Produção" : "Homologação (nota de teste)"}
        </Linha>
        {dados.municipioFatoGerador && (
          <Linha rotulo="Município do fato gerador">{dados.municipioFatoGerador}</Linha>
        )}
      </dl>
      {nfse && (
        <dl className="grid gap-4 border-t border-linha pt-4 sm:grid-cols-2">
          <Linha rotulo="Tributação nacional">{nfse.cTribNac ?? "Não informada"}</Linha>
          <Linha rotulo="Local de incidência">{nfse.cLocalidadeIncid ?? "Não informado"}</Linha>
          <Linha rotulo="Valor do serviço">R$ {formatarNumero(nfse.vServ)}</Linha>
          <Linha rotulo="ISSQN">R$ {formatarNumero(nfse.vISSQN)}</Linha>
          <Linha rotulo="IBS e CBS declarados">
            {nfse.vIBSTot === null ? "Não informado" : `R$ ${formatarNumero(nfse.vIBSTot)}`}
          </Linha>
        </dl>
      )}
    </Bloco>
  );
}
