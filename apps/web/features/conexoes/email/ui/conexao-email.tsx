"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { RETENCOES_EM_DIAS } from "@/shared/contratos/v1-entrada";
import { mensagemParaPessoa } from "@/shared/lib/chamar-api";
import { useEu } from "@/features/sessao";
import { Aviso } from "@/shared/ui/aviso";
import { Botao } from "@/shared/ui/botao";
import { Bloco } from "@/shared/ui/cabecalho-de-pagina";
import { CampoMarcacao, CampoSelecao, CampoTexto } from "@/shared/ui/campo";
import { Carregando, EstadoErro } from "@/shared/ui/estados";
import { Selo } from "@/shared/ui/marca";
import { useAtualizarEntrada, useConfigEntrada, useTrocarApelido } from "../hooks/use-entrada";
import { DIAS_DO_PEDIDO, conferirApelido, textoDasNotasDoMes } from "../model/entrada";

type Copia = "nada" | "copiado" | "falhou";

export function ConexaoEmail() {
  const eu = useEu();
  const config = useConfigEntrada();
  const atualizar = useAtualizarEntrada();
  const trocar = useTrocarApelido();

  const [copia, setCopia] = useState<Copia>("nada");
  const [trocando, setTrocando] = useState(false);
  const [apelido, setApelido] = useState("");
  const [erroDoApelido, setErroDoApelido] = useState<string | undefined>(undefined);
  const [confirmando, setConfirmando] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    if (copia !== "copiado") return;
    const espera = setTimeout(() => setCopia("nada"), 3000);
    return () => clearTimeout(espera);
  }, [copia]);

  if (config.isPending) return <Carregando texto="Carregando o e-mail de entrada…" />;
  if (config.isError) {
    return (
      <EstadoErro
        mensagem={mensagemParaPessoa(config.error)}
        aoTentarDeNovo={() => config.refetch()}
      />
    );
  }

  const c = config.data;
  const souDono = eu.data?.papel === "dono";
  const parado = !souDono || atualizar.isPending;
  const erroDaAcao = atualizar.isError ? atualizar.error : trocar.isError ? trocar.error : null;

  async function copiar() {
    try {
      await navigator.clipboard.writeText(c.endereco);
      setCopia("copiado");
    } catch {
      setCopia("falhou");
    }
  }

  function aoPedirTroca(evento: FormEvent) {
    evento.preventDefault();
    const conferido = conferirApelido(apelido);
    if (!conferido.ok) {
      setErroDoApelido(conferido.erro);
      return;
    }
    setErroDoApelido(undefined);
    // null marca "apelido em branco" para a confirmação; o texto é a base digitada.
    setConfirmando(conferido.base ?? null);
  }

  function aoConfirmarTroca(base: string | null) {
    trocar.mutate(base === null ? {} : { base }, {
      onSuccess: () => {
        setTrocando(false);
        setConfirmando(undefined);
        setApelido("");
      },
    });
  }

  return (
    <div className="flex flex-col gap-5">
      {erroDaAcao && <Aviso tom="erro">{mensagemParaPessoa(erroDaAcao)}</Aviso>}

      <Bloco aria-labelledby="titulo-email" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="titulo-email" className="text-lg font-semibold">
            E-mail de entrada de notas
          </h2>
          <Selo tom={c.emailLigado ? "sucesso" : "neutro"}>
            {c.emailLigado ? "Ativo" : "Desligado"}
          </Selo>
        </div>
        <p className="text-texto-suave">
          Todo XML que chegar neste endereço entra na carteira e é conferido, sem ninguém subir
          arquivo.
        </p>

        <div className="flex flex-wrap items-center gap-3 rounded-bloco bg-fundo p-3">
          <p className="min-w-0 flex-1 font-mono text-[15px] break-all">
            <span className="sr-only">Endereço de entrada: </span>
            {c.endereco}
          </p>
          <Botao variante="secundario" onClick={copiar}>
            {copia === "copiado" ? "Copiado" : "Copiar"}
          </Botao>
        </div>
        <p role="status" className="text-sm text-texto-fraco">
          {copia === "falhou" && "Não deu para copiar. Selecione o endereço e copie com Ctrl+C."}
        </p>

        {!c.emailLigado && (
          <Aviso tom="atencao">
            Com o e-mail desligado, o endereço não recebe notas: o que for enviado é recusado.
          </Aviso>
        )}

        <ol className="list-decimal pl-5 text-texto-suave">
          <li>
            No sistema emissor do cliente, coloque este endereço no campo de e-mail do contador.
            Muitos sistemas já mandam o XML sozinhos.
          </li>
          <li>
            Ou crie no e-mail do escritório uma regra que encaminhe para cá as mensagens com XML.
          </li>
          <li>Pronto. O cliente certo é achado pelo CNPJ da nota.</li>
        </ol>

        <CampoMarcacao
          rotulo="Receber notas por este endereço"
          checked={c.emailLigado}
          disabled={parado}
          onChange={(e) => atualizar.mutate({ emailLigado: e.target.checked })}
        />

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-linha pt-4">
          <p aria-live="polite">
            <strong>{textoDasNotasDoMes(c.notasDoMesPeloEmail)}</strong>
          </p>
          <Link href="/configuracoes/conexoes/quarentena">Ver a quarentena</Link>
        </div>
        <p className="text-sm text-texto-fraco">
          Por segurança, só entra XML com assinatura digital válida e de um CNPJ da sua carteira. O
          resto vai para a quarentena.
        </p>
        {!souDono && (
          <p className="text-sm text-texto-fraco">
            Só quem é dono do escritório muda estas opções.
          </p>
        )}
      </Bloco>

      <Bloco aria-labelledby="titulo-apelido" className="flex flex-col gap-4">
        <h2 id="titulo-apelido" className="text-lg font-semibold">
          Trocar o endereço
        </h2>
        <p className="text-texto-suave">
          O endereço leva o nome do escritório e quatro caracteres aleatórios, para ninguém
          adivinhar. Se ele vazar, troque.
        </p>

        {!trocando ? (
          <div>
            <Botao variante="secundario" disabled={!souDono} onClick={() => setTrocando(true)}>
              Trocar o endereço
            </Botao>
          </div>
        ) : confirmando !== undefined ? (
          <Aviso tom="atencao" titulo="Trocar o endereço agora?">
            <p>
              O endereço atual para de aceitar notas na hora. Quem ainda manda para ele precisa ser
              avisado do novo.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Botao
                variante="perigo"
                carregando={trocar.isPending}
                onClick={() => aoConfirmarTroca(confirmando)}
              >
                Sim, trocar
              </Botao>
              <Botao variante="secundario" onClick={() => setConfirmando(undefined)}>
                Não
              </Botao>
            </div>
          </Aviso>
        ) : (
          <form onSubmit={aoPedirTroca} noValidate className="flex max-w-md flex-col gap-3">
            <CampoTexto
              rotulo="Novo apelido (opcional)"
              value={apelido}
              onChange={(e) => setApelido(e.target.value)}
              erro={erroDoApelido}
              dica="Em branco, o Conforma usa o nome do escritório."
              autoComplete="off"
              spellCheck={false}
            />
            <div className="flex flex-wrap gap-2">
              <Botao type="submit">Continuar</Botao>
              <Botao
                variante="secundario"
                onClick={() => {
                  setTrocando(false);
                  setErroDoApelido(undefined);
                }}
              >
                Cancelar
              </Botao>
            </div>
          </form>
        )}
      </Bloco>

      <Bloco aria-labelledby="titulo-retencao" className="flex flex-col gap-4">
        <h2 id="titulo-retencao" className="text-lg font-semibold">
          Quanto tempo o XML fica guardado
        </h2>
        <p className="text-texto-suave">
          Depois desse prazo o XML é apagado. A nota lida e as pendências continuam.
        </p>
        <div className="max-w-80">
          <CampoSelecao
            rotulo="Guardar o XML por"
            value={c.retencaoDias}
            disabled={parado}
            onChange={(e) =>
              atualizar.mutate({
                retencaoDias: Number(e.target.value) as (typeof RETENCOES_EM_DIAS)[number],
              })
            }
          >
            {RETENCOES_EM_DIAS.map((dias) => (
              <option key={dias} value={dias}>
                {dias} dias
              </option>
            ))}
          </CampoSelecao>
        </div>
      </Bloco>

      <Bloco aria-labelledby="titulo-pedido" className="flex flex-col gap-4">
        <h2 id="titulo-pedido" className="text-lg font-semibold">
          Pedido automático de notas
        </h2>
        <p className="text-texto-suave">
          No dia escolhido, o Conforma manda por e-mail o link de envio aos contatos que recebem
          avisos, dos clientes que ainda não mandaram as notas do mês anterior.
        </p>
        <CampoMarcacao
          rotulo="Pedir as notas sozinho"
          checked={c.pedidoLigado}
          disabled={parado}
          onChange={(e) => atualizar.mutate({ pedidoLigado: e.target.checked })}
        />
        <div className="max-w-80">
          <CampoSelecao
            rotulo="Dia do mês"
            value={c.diaPedido}
            disabled={parado || !c.pedidoLigado}
            onChange={(e) => atualizar.mutate({ diaPedido: Number(e.target.value) })}
            dica="Vai até o dia 28 para valer em todos os meses."
          >
            {DIAS_DO_PEDIDO.map((dia) => (
              <option key={dia} value={dia}>
                Dia {dia}
              </option>
            ))}
          </CampoSelecao>
        </div>
      </Bloco>
    </div>
  );
}
