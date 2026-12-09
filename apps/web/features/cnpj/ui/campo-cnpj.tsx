"use client";

import { useEffect, useRef } from "react";
import { cnpjValido, formatarCnpj, normalizarCnpj } from "@conforma/dominio/cnpj";
import type { DadosCnpj } from "@/shared/contratos/v1";
import { mensagemParaPessoa } from "@/shared/lib/chamar-api";
import { Aviso } from "@/shared/ui/aviso";
import { CampoTexto } from "@/shared/ui/campo";
import { useConsultaCnpj } from "../hooks/use-consulta-cnpj";

const DIGITO_ERRADO = "Confira o CNPJ: o dígito verificador não bate.";

/**
 * Campo de CNPJ (numérico ou alfanumérico). Com 14 posições e dígito certo, consulta a API
 * e entrega os dados por `aoEncontrar`; dígito errado nem chega a consultar.
 */
export function CampoCnpj({
  rotulo = "CNPJ",
  valor,
  aoMudar,
  aoEncontrar,
  erro,
  desabilitado = false,
}: {
  rotulo?: string;
  valor: string;
  aoMudar: (texto: string) => void;
  aoEncontrar: (empresa: DadosCnpj) => void;
  erro?: string | undefined;
  desabilitado?: boolean;
}) {
  const normalizado = normalizarCnpj(valor);
  const digitoErrado = normalizado !== null && !cnpjValido(normalizado);
  const consulta = useConsultaCnpj(
    normalizado && !digitoErrado && !desabilitado ? normalizado : null,
  );

  const jaPreenchido = useRef<string | null>(null);
  const aoEncontrarRef = useRef(aoEncontrar);
  useEffect(() => {
    aoEncontrarRef.current = aoEncontrar;
  });
  useEffect(() => {
    if (!normalizado) jaPreenchido.current = null;
    const dados = consulta.data;
    if (normalizado && dados?.disponivel && dados.empresa && jaPreenchido.current !== normalizado) {
      jaPreenchido.current = normalizado;
      aoEncontrarRef.current(dados.empresa);
    }
  }, [consulta.data, normalizado]);

  const consultando = consulta.isFetching;
  const indisponivel = consulta.data?.disponivel === false;
  const naoAchou = consulta.data?.disponivel === true && consulta.data.empresa === null;

  return (
    <div className="flex flex-col gap-2">
      <CampoTexto
        rotulo={rotulo}
        value={valor}
        onChange={(e) => {
          const texto = e.target.value;
          const limpo = normalizarCnpj(texto);
          aoMudar(limpo ? formatarCnpj(limpo) : texto);
        }}
        erro={erro ?? (digitoErrado ? DIGITO_ERRADO : undefined)}
        dica={consultando ? "Buscando os dados do CNPJ…" : "Pode ter letras, como nos CNPJs novos."}
        placeholder="00.000.000/0000-00"
        maxLength={18}
        autoComplete="off"
        spellCheck={false}
        disabled={desabilitado}
        className="font-mono"
      />
      {indisponivel && (
        <Aviso tom="atencao">
          Não conseguimos consultar agora. Preencha os dados à mão; dá para corrigir depois.
        </Aviso>
      )}
      {naoAchou && (
        <Aviso tom="atencao">
          Não encontramos esse CNPJ na base consultada. Preencha os dados à mão.
        </Aviso>
      )}
      {consulta.isError && <Aviso tom="atencao">{mensagemParaPessoa(consulta.error)}</Aviso>}
    </div>
  );
}
