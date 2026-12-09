"use client";

// Caminhos diretos para a análise: o índice dela importa a sessão, e a sessão monta esta busca.
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { formatarCnpj } from "@conforma/dominio/cnpj";
import { ROTAS_V1, type Cliente } from "@/shared/contratos/v1";
import { ErroDeApi, chamarApiLista } from "@/shared/lib/chamar-api";
import { listarNotas } from "@/features/analise/api/analise";
import { useBuscarNota } from "@/features/analise/hooks/use-analise";
import {
  detectarChaveDeAcesso,
  faltamParaChave,
  numeroComPontos,
  numeroDeNotaDigitado,
  rotuloDoModelo,
  rotuloDoResultado,
} from "@/features/analise/model/apresentacao";
import { PONTES } from "@/features/analise/model/pontes";
import { Dialogo } from "@/shared/ui/dialogo";

const ESPERA = 250;
const NADA_ACHADO = "Nada encontrado para o que você digitou.";

type Resultado = {
  id: string;
  grupo: "Clientes" | "Notas" | "Nota por chave" | "Ações";
  texto: string;
  detalhe?: string | undefined;
  href: string | null;
};

const ACOES = [
  {
    id: "importar",
    texto: "Importar notas",
    href: PONTES.importar.caminho(),
    palavras: "importar notas",
  },
  {
    id: "pendencias",
    texto: "Ver as pendências",
    href: "/pendencias",
    palavras: "pendências pendencias ver",
  },
  { id: "clientes", texto: "Ver os clientes", href: "/clientes", palavras: "clientes ver" },
];

function textoDoErro(erro: unknown): string {
  if (erro instanceof ErroDeApi && erro.codigo === "LIMITE")
    return "Muitas buscas seguidas. Espere um instante.";
  return "Não conseguimos buscar agora.";
}

/**
 * Busca universal (Ctrl+K). Diálogo sem URL: o texto e a chave de acesso ficam em estado do
 * componente. A chave vai só no corpo do POST e nunca em chave de cache, URL ou mensagem.
 */
export function BuscaGlobal() {
  const roteador = useRouter();
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState("");
  const [esperado, setEsperado] = useState("");
  const [destaque, setDestaque] = useState(0);
  const campo = useRef<HTMLInputElement>(null);
  const id = useId();

  const chave = detectarChaveDeAcesso(texto);
  const termo = esperado.trim();
  const numero = numeroDeNotaDigitado(termo);
  const consultaDeTexto = !chave && termo.length >= 2 && !numero;

  // Espera a pessoa parar de digitar; a consulta anterior é cancelada pelo TanStack (AbortSignal).
  useEffect(() => {
    const t = setTimeout(() => setEsperado(texto), ESPERA);
    return () => clearTimeout(t);
  }, [texto]);

  useEffect(() => {
    function aoTeclar(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (aberto) campo.current?.focus();
        else setAberto(true);
      }
    }
    const abrir = () => setAberto(true);
    document.addEventListener("keydown", aoTeclar);
    document.addEventListener("conforma:buscar", abrir);
    return () => {
      document.removeEventListener("keydown", aoTeclar);
      document.removeEventListener("conforma:buscar", abrir);
    };
  }, [aberto]);

  const clientes = useQuery({
    queryKey: ["busca", "clientes", termo],
    queryFn: ({ signal }) =>
      chamarApiLista<Cliente>(`${ROTAS_V1.clientes}?q=${encodeURIComponent(termo)}&porPagina=5`, {
        sinal: signal,
      }),
    enabled: aberto && consultaDeTexto,
    gcTime: 0,
    retry: false,
  });
  const notas = useQuery({
    queryKey: ["busca", "notas", numero],
    queryFn: ({ signal }) => listarNotas({ numero: numero!, pagina: 1, porPagina: 5 }, signal),
    enabled: aberto && !!numero,
    gcTime: 0,
    retry: false,
  });
  const porChave = useBuscarNota();
  const buscarPorChave = porChave.mutate;
  const chaveDigitada = chave?.tipo === "chave" ? chave.chave : null;
  useEffect(() => {
    if (aberto && chaveDigitada) buscarPorChave({ chave: chaveDigitada });
  }, [aberto, chaveDigitada, buscarPorChave]);

  const resultados: Resultado[] = useMemo(() => {
    const lista: Resultado[] = [];
    for (const c of clientes.data?.dados ?? [])
      lista.push({
        id: `c-${c.id}`,
        grupo: "Clientes",
        texto: c.razaoSocial,
        detalhe: formatarCnpj(c.cnpj),
        href: `/clientes/${c.id}`,
      });
    for (const n of notas.data?.dados ?? [])
      lista.push({
        id: `n-${n.id}`,
        grupo: "Notas",
        texto: `${rotuloDoModelo(n.modelo)} ${numeroComPontos(n.numero)}, de ${n.clienteNome}`,
        detalhe: rotuloDoResultado(n.resultado, n.simulado).texto,
        href: PONTES.nota.ativa ? PONTES.nota.caminho(n.id) : null,
      });
    const achada = porChave.data;
    if (achada)
      lista.push({
        id: `k-${achada.id}`,
        grupo: "Nota por chave",
        texto: `Nota encontrada: ${rotuloDoModelo(achada.modelo)} ${numeroComPontos(achada.numero)}, de ${achada.clienteNome}`,
        href: PONTES.nota.ativa ? PONTES.nota.caminho(achada.id) : null,
      });
    const t = termo.toLowerCase();
    if (t.length >= 2 && !chave)
      for (const a of ACOES)
        if (a.palavras.includes(t) || a.texto.toLowerCase().includes(t))
          lista.push({ id: `a-${a.id}`, grupo: "Ações", texto: a.texto, href: a.href });
    if (clientes.data?.dados[0] && !chave)
      lista.push({
        id: "a-pend-cliente",
        grupo: "Ações",
        texto: `Ver as pendências de ${clientes.data.dados[0].razaoSocial}`,
        href: `/pendencias?clienteId=${clientes.data.dados[0].id}`,
      });
    return lista;
  }, [clientes.data, notas.data, porChave.data, termo, chave]);

  function fechar() {
    setAberto(false);
    setTexto("");
    setEsperado("");
    porChave.reset();
  }

  function abrir(r: Resultado | undefined) {
    if (!r?.href) return;
    roteador.push(r.href);
    fechar();
  }

  const carregando =
    (consultaDeTexto && clientes.isFetching) ||
    (!!numero && notas.isFetching) ||
    porChave.isPending;
  const erro = clientes.error ?? notas.error ?? porChave.error;
  const chaveNaoAchada = chaveDigitada && porChave.isSuccess && porChave.data === null;
  const semResultado =
    !carregando &&
    !erro &&
    !chaveNaoAchada &&
    !chave &&
    termo.length >= 2 &&
    resultados.length === 0 &&
    (clientes.isSuccess || notas.isSuccess);

  let mensagem: string | null = null;
  if (chave?.tipo === "incompleta")
    mensagem = `A chave tem ${chave.digitos} dígitos; faltam ${faltamParaChave(chave.digitos)}.`;
  else if (chaveNaoAchada) mensagem = "Nenhuma nota com essa chave neste escritório";
  else if (erro) mensagem = textoDoErro(erro);
  else if (semResultado) mensagem = NADA_ACHADO;

  // O leitor de tela ouve só a quantidade, nunca o texto digitado.
  const anuncio = carregando
    ? "Buscando…"
    : (mensagem ?? (resultados.length > 0 ? `${resultados.length} resultados` : ""));

  return (
    <Dialogo aberto={aberto} aoFechar={fechar} titulo="Buscar" largura="max-w-xl">
      <div className="flex flex-col gap-3">
        <label htmlFor={`${id}-campo`} className="font-semibold">
          Cliente, número da nota ou chave de acesso
        </label>
        <input
          id={`${id}-campo`}
          ref={campo}
          autoFocus
          type="search"
          role="combobox"
          aria-expanded={resultados.length > 0}
          aria-controls={`${id}-lista`}
          aria-activedescendant={
            resultados[destaque] ? `${id}-${resultados[destaque].id}` : undefined
          }
          autoComplete="off"
          spellCheck={false}
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
            setDestaque(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setDestaque((d) => Math.min(d + 1, resultados.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setDestaque((d) => Math.max(d - 1, 0));
            } else if (e.key === "Enter") {
              e.preventDefault();
              abrir(resultados[destaque]);
            }
          }}
          className="min-h-11 rounded-campo border border-borda-campo bg-superficie px-3"
        />
        <p role="status" className="min-h-6 text-sm text-texto-suave">
          {anuncio}
        </p>
        <ul
          id={`${id}-lista`}
          role="listbox"
          aria-label="Resultados da busca"
          className="m-0 flex list-none flex-col gap-1 p-0"
        >
          {resultados.map((r, i) => (
            <li
              key={r.id}
              id={`${id}-${r.id}`}
              role="option"
              aria-selected={i === destaque}
              aria-disabled={r.href ? undefined : true}
              onClick={() => abrir(r)}
              className={`flex min-h-11 cursor-pointer flex-wrap items-center gap-2 rounded-campo px-3 py-2 ${
                i === destaque ? "bg-primaria-clara" : ""
              }`}
            >
              <span className="text-xs font-semibold text-texto-suave">{r.grupo}</span>
              <span className="font-semibold">{r.texto}</span>
              {r.detalhe && <span className="text-sm text-texto-suave">{r.detalhe}</span>}
              {!r.href && <span className="text-xs text-texto-suave">(em breve)</span>}
            </li>
          ))}
        </ul>
      </div>
    </Dialogo>
  );
}
