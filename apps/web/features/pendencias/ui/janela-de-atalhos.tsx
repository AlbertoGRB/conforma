"use client";

import { Botao } from "@/shared/ui/botao";
import { Dialogo } from "@/shared/ui/dialogo";

const GERAIS = [
  ["Ctrl+K ou Cmd+K", "Abre a busca"],
  ["?", "Abre esta janela"],
  ["Esc", "Fecha a janela aberta"],
];
const DA_LISTA = [
  ["Seta para cima ou para baixo", "Move o foco entre as causas"],
  ["Enter", "Abre ou fecha as notas da causa"],
];
const DE_ESCRITA = [
  ["R", "Marcar como resolvida (ou reabrir, nas abas de resolvidas e ignoradas)"],
  ["I", "Ignorar, com o motivo"],
  ["A", "Avisar o cliente (gravidade bloqueia ou corrigir)"],
];

function Grupo({ titulo, linhas }: { titulo: string; linhas: string[][] }) {
  return (
    <section aria-label={titulo}>
      <h3 className="font-semibold">{titulo}</h3>
      <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        {linhas.map(([tecla, texto]) => (
          <div key={tecla} className="contents">
            <dt>
              <kbd className="rounded-campo border border-borda-campo bg-fundo px-2 py-0.5 text-sm">
                {tecla}
              </kbd>
            </dt>
            <dd>{texto}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** As linhas de escrita somem para quem só lê e quando a conta está só para leitura. */
export function JanelaDeAtalhos({
  aberto,
  aoFechar,
  podeEscrever,
}: {
  aberto: boolean;
  aoFechar: () => void;
  podeEscrever: boolean;
}) {
  return (
    <Dialogo aberto={aberto} aoFechar={aoFechar} titulo="Atalhos de teclado">
      <Grupo titulo="Em qualquer tela" linhas={GERAIS} />
      <Grupo
        titulo="Com o foco numa causa"
        linhas={podeEscrever ? [...DA_LISTA, ...DE_ESCRITA] : DA_LISTA}
      />
      <p className="text-sm text-texto-suave">
        As letras só funcionam com o foco na lista de causas, nunca dentro de um campo. Tudo o que
        elas fazem também existe como botão.
      </p>
      <div className="flex justify-end">
        <Botao onClick={aoFechar}>Fechar</Botao>
      </div>
    </Dialogo>
  );
}
