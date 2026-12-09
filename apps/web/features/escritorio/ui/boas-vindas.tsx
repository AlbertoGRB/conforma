"use client";

import { useEu } from "@/features/sessao";
import { Bloco } from "@/shared/ui/cabecalho-de-pagina";
import { Carregando } from "@/shared/ui/estados";
import { LogoConforma } from "@/shared/ui/marca";
import { FormularioBoasVindas } from "./formulario-boas-vindas";

const ETAPAS = [
  { rotulo: "Escritório", atual: true },
  { rotulo: "Clientes", atual: false },
  { rotulo: "Raio-X grátis", atual: false },
];

export function BoasVindas() {
  const eu = useEu();
  const primeiroNome = eu.data?.usuario.nome.split(" ")[0];

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex items-center justify-between bg-menu px-6 py-4">
        <LogoConforma />
      </header>
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-5 py-10">
        <ol aria-label="Etapas" className="flex flex-wrap gap-3">
          {ETAPAS.map((etapa, i) => (
            <li
              key={etapa.rotulo}
              aria-current={etapa.atual ? "step" : undefined}
              className="flex items-center gap-2"
            >
              <span
                aria-hidden="true"
                className={`grid size-7 place-items-center rounded-full border text-sm font-semibold ${
                  etapa.atual
                    ? "border-primaria bg-primaria text-white"
                    : "border-borda-campo bg-superficie text-texto-fraco"
                }`}
              >
                {i + 1}
              </span>
              <span className={etapa.atual ? "font-semibold" : "text-texto-suave"}>
                {etapa.rotulo}
                {!etapa.atual && <span className="text-texto-fraco"> (em breve)</span>}
              </span>
            </li>
          ))}
        </ol>

        <Bloco className="flex flex-col gap-6">
          <div className="flex flex-col gap-1">
            <h1 className="text-[26px] leading-tight font-semibold">
              {primeiroNome ? `Olá, ${primeiroNome}. ` : ""}Conte sobre o seu escritório.
            </h1>
            <p className="text-texto-suave">
              Digite o CNPJ e o resto vem preenchido. Esses dados aparecem no relatório que o seu
              cliente recebe.
            </p>
          </div>
          {eu.data ? <FormularioBoasVindas eu={eu.data} /> : <Carregando />}
        </Bloco>
      </main>
    </div>
  );
}
