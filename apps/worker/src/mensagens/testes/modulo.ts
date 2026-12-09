import type { MensagemNova } from "@conforma/dominio/mensagem";
import { processarUmaVez, type NomeFila } from "../../fila.ts";
import { montarComDependencias } from "../index.ts";
import { criarMensageiroCom } from "../mensageiro.ts";
import type { ConfigDoNumero, ContatoDoBanco } from "../portas.ts";
import { ESCRITORIO, montarFalsos, numeroConectado } from "./falsos.ts";

export const TELEFONE_DO_CONTATO = "+5511987651234";
export const EMAIL_DO_CONTATO = "contato.sintetico@exemplo.test";
export const TEXTO_DO_AVISO = "Faltam 3 notas do cliente Ficticio Ltda neste mes.";

/** O módulo inteiro montado com falsos e o Mensageiro de verdade, para os testes de ponta a ponta. */
export function montarModuloDeTeste(inicio?: string) {
  const falsos = montarFalsos(inicio);
  const { relogio, fila, repo, estado, dependencias, log } = falsos;
  const mensageiro = criarMensageiroCom({
    repo,
    fila,
    agora: relogio.ler,
    aleatorio: dependencias.aleatorio,
    segredoDoDestino: dependencias.segredoDoDestino,
  });
  const modulo = montarComDependencias({ fila, mensageiro, agora: relogio.ler, log }, dependencias);
  const consumidor = (nome: NomeFila) => {
    const achado = modulo.consumidores.find((c) => c.fila === nome);
    if (!achado) throw new Error(`sem consumidor para ${nome}`);
    return achado;
  };

  let contatos = 0;
  function novoContato(campos: Partial<ContatoDoBanco> = {}, escritorioId = ESCRITORIO): string {
    const id = `cccccccc-cccc-4ccc-8ccc-${String(++contatos).padStart(12, "0")}`;
    estado.contatos.set(id, {
      escritorioId,
      telefone: TELEFONE_DO_CONTATO,
      email: EMAIL_DO_CONTATO,
      canalPreferido: null,
      recebeAvisos: true,
      ...campos,
    });
    return id;
  }

  function ligarNumero(campos: Partial<ConfigDoNumero> = {}) {
    estado.numeros.set(ESCRITORIO, numeroConectado(campos));
  }

  let avisos = 0;
  function aviso(
    destino: MensagemNova["destino"],
    campos: Partial<MensagemNova> = {},
  ): MensagemNova {
    return {
      escritorioId: ESCRITORIO,
      tipo: "aviso_cliente",
      destino,
      preferencia: "auto",
      assunto: "Faltam notas",
      texto: TEXTO_DO_AVISO,
      chaveDeduplicacao: `aviso-${++avisos}`,
      ...campos,
    };
  }

  const processar = (nome: NomeFila) => processarUmaVez(fila, consumidor(nome), log);

  /** Deixa o relógio andar até cada mensagem ficar pronta e consome a fila, até esvaziar. */
  async function esgotar(nome: NomeFila = "mensagens", limite = 2000) {
    for (let volta = 0; volta < limite; volta++) {
      const proximas = fila.itens.filter((i) => i.fila === nome);
      if (proximas.length === 0) return;
      const primeira = Math.min(...proximas.map((i) => i.visivelEm));
      if (primeira > relogio.agora.getTime())
        relogio.avancar((primeira - relogio.agora.getTime()) / 1000);
      await processarUmaVez(fila, consumidor(nome), log);
    }
    throw new Error("a fila não esvaziou");
  }

  return {
    ...falsos,
    mensageiro,
    modulo,
    consumidor,
    processar,
    esgotar,
    novoContato,
    ligarNumero,
    aviso,
  };
}
