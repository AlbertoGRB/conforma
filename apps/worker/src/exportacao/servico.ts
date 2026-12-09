import {
  ARQUIVOS_DA_EXPORTACAO,
  CABECALHO_DE_AVISOS,
  CABECALHO_DE_CLIENTES,
  CABECALHO_DE_NOTAS,
  CABECALHO_DE_PENDENCIAS,
  INICIO_DO_CSV,
  leiaMe,
  linhaCsv,
  linhaDeAviso,
  linhaDeCliente,
  linhaDeNota,
  linhaDePendencia,
} from "@conforma/dominio/exportacao";
import {
  ErroTemporario,
  type ContextoDoConsumidor,
  type Registrador,
  type Rotina,
} from "../fila.ts";
import type {
  ArmazenamentoDaExportacao,
  ClienteDaPagina,
  MotivoDeFalha,
  PedidoDeExportacao,
  RepositorioDaExportacao,
} from "./portas.ts";
import { montarZip, type ArquivoDoZip } from "./zip.ts";

export const TAMANHO_DA_PAGINA = 1000;
const PEDIDOS_POR_VEZ = 5;
const TEMPO_MAXIMO_MS = 8 * 60_000;
/** A rotina tem 3 tentativas (consumidor de `rotinas`): na última, o que era passageiro vira falha. */
const ULTIMA_TENTATIVA = 3;

type Dependencias = {
  repositorio: RepositorioDaExportacao;
  armazenamento: ArmazenamentoDaExportacao;
  agora: () => Date;
  log: Registrador;
  tempoMaximoMs?: number;
};

class TempoEsgotado extends Error {}

/** Conteúdo da planilha: BOM, cabeçalho e uma linha por registro, página a página. */
async function* planilha<T extends { id: string }>(
  cabecalho: readonly string[],
  proxima: (depoisDe: string | null) => Promise<T[]>,
  linha: (item: NoInfer<T>) => string,
): AsyncGenerator<string> {
  yield INICIO_DO_CSV + linhaCsv([...cabecalho]);
  let cursor: string | null = null;
  for (;;) {
    const pagina = await proxima(cursor);
    if (pagina.length > 0) yield pagina.map(linha).join("");
    if (pagina.length < TAMANHO_DA_PAGINA) return;
    cursor = pagina[pagina.length - 1]!.id;
  }
}

export function criarServicoDaExportacao(d: Dependencias) {
  /** Monta o CNPJ do cliente de cada linha. O mapa nasce da própria página de clientes. */
  function cnpjsDoEscritorio(escritorioId: string) {
    const conhecidos = new Map<string, string>();
    return {
      guardar(id: string, cnpj: string) {
        conhecidos.set(id, cnpj);
      },
      async garantir(ids: string[]) {
        const faltam = [...new Set(ids)].filter((id) => !conhecidos.has(id));
        if (faltam.length === 0) return;
        for (const [id, cnpj] of await d.repositorio.cnpjsDosClientes(escritorioId, faltam)) {
          conhecidos.set(id, cnpj);
        }
      },
      de(id: string): string {
        const cnpj = conhecidos.get(id);
        if (cnpj === undefined) throw new Error("cliente da linha não encontrado");
        return cnpj;
      },
    };
  }

  function arquivosDoZip(escritorioId: string, geradoEm: string): ArquivoDoZip[] {
    const r = d.repositorio;
    const cnpjs = cnpjsDoEscritorio(escritorioId);
    const conteudos: Record<string, () => AsyncIterable<string>> = {
      "leia-me.txt": async function* () {
        yield leiaMe({ geradoEm });
      },
      "clientes.csv": () =>
        planilha<ClienteDaPagina>(
          CABECALHO_DE_CLIENTES,
          async (cursor) => {
            const pagina = await r.clientes(escritorioId, cursor, TAMANHO_DA_PAGINA);
            for (const c of pagina) cnpjs.guardar(c.id, c.cnpj);
            return pagina;
          },
          linhaDeCliente,
        ),
      "notas.csv": () =>
        planilha(
          CABECALHO_DE_NOTAS,
          async (cursor) => {
            const pagina = await r.notas(escritorioId, cursor, TAMANHO_DA_PAGINA);
            await cnpjs.garantir(pagina.map((n) => n.clienteId));
            return pagina;
          },
          (n) => linhaDeNota({ ...n, cnpjCliente: cnpjs.de(n.clienteId) }),
        ),
      "pendencias.csv": () =>
        planilha(
          CABECALHO_DE_PENDENCIAS,
          async (cursor) => {
            const pagina = await r.pendencias(escritorioId, cursor, TAMANHO_DA_PAGINA);
            await cnpjs.garantir(pagina.map((p) => p.clienteId));
            return pagina;
          },
          (p) => linhaDePendencia({ ...p, cnpjCliente: cnpjs.de(p.clienteId) }),
        ),
      "avisos.csv": () =>
        planilha(
          CABECALHO_DE_AVISOS,
          async (cursor) => {
            const pagina = await r.avisos(escritorioId, cursor, TAMANHO_DA_PAGINA);
            await cnpjs.garantir(pagina.map((a) => a.clienteId));
            return pagina;
          },
          (a) => linhaDeAviso({ ...a, cnpjCliente: cnpjs.de(a.clienteId) }),
        ),
    };
    return ARQUIVOS_DA_EXPORTACAO.map((a) => ({ nome: a.nome, conteudo: conteudos[a.nome]! }));
  }

  async function falhar(pedido: PedidoDeExportacao, motivo: MotivoDeFalha) {
    await d.repositorio.falhar(pedido.exportacaoId, motivo);
    d.log("exportacao_falhou", {
      exportacaoId: pedido.exportacaoId,
      escritorioId: pedido.escritorioId,
      motivo,
    });
  }

  /** Um pedido: trava, gera o ZIP em fluxo, grava no Storage e conclui. Nunca grava o conteúdo no log. */
  async function gerarUm(pedido: PedidoDeExportacao, contexto: ContextoDoConsumidor) {
    const { exportacaoId, escritorioId } = pedido;
    if (!(await d.repositorio.iniciar(exportacaoId))) return;

    const inicio = Date.now();
    const zip = montarZip(arquivosDoZip(escritorioId, d.agora().toISOString()));
    const caminho = `${escritorioId}/${exportacaoId}.zip`;

    // O erro de dentro das planilhas atravessa o fluxo e chega à gravação como "fetch failed":
    // guardar o original é o que deixa distinguir banco passageiro de dado ruim.
    let erroDaGeracao = null as unknown;
    zip.fluxo.on("error", (erro) => {
      erroDaGeracao ??= erro;
    });

    let relogio: ReturnType<typeof setTimeout> | undefined;
    const prazo = new Promise<never>((_, rejeitar) => {
      relogio = setTimeout(() => {
        const esgotou = new TempoEsgotado();
        rejeitar(esgotou);
        zip.fluxo.destroy(esgotou);
      }, d.tempoMaximoMs ?? TEMPO_MAXIMO_MS);
    });
    try {
      await Promise.race([d.armazenamento.gravar(caminho, zip.fluxo), prazo]);
    } catch (erro) {
      const causa = erroDaGeracao ?? erro;
      if (causa instanceof TempoEsgotado) return await falhar(pedido, "tempo_esgotado");
      const passageiro = causa instanceof ErroTemporario || erroDaGeracao === null;
      if (!passageiro) return await falhar(pedido, "erro_ao_montar");
      if (contexto.tentativas >= ULTIMA_TENTATIVA) {
        return await falhar(pedido, erroDaGeracao === null ? "armazenamento" : "erro_ao_montar");
      }
      await d.repositorio.devolver(exportacaoId);
      throw causa instanceof ErroTemporario
        ? causa
        : new ErroTemporario("armazenamento indisponível", 60);
    } finally {
      clearTimeout(relogio);
    }

    await d.repositorio.concluir(exportacaoId, zip.bytes());
    d.log("exportacao_gerada", {
      exportacaoId,
      escritorioId,
      situacao: "pronta",
      tamanho: zip.bytes(),
      duracaoMs: Date.now() - inicio,
    });
  }

  async function gerarPendentes(contexto: ContextoDoConsumidor) {
    const pedidos = await d.repositorio.paraGerar(PEDIDOS_POR_VEZ);
    for (const pedido of pedidos) await gerarUm(pedido, contexto);
  }

  const gerarExportacoes: Rotina = (contexto) => gerarPendentes(contexto);

  /** Retenção: tira do Storage o ZIP de mais de 7 dias e só então marca no banco; depois varre os órfãos. */
  const expirarExportacoes: Rotina = async (contexto) => {
    const vencidas = await d.repositorio.vencidas(500);
    if (vencidas.length > 0) {
      await d.armazenamento.apagar(vencidas.map((v) => v.caminho));
      await d.repositorio.marcarExpiradas(vencidas.map((v) => v.exportacaoId));
      d.log("exportacoes_expiradas", { quantidade: vencidas.length });
    }
    const orfas = await d.repositorio.orfas(500);
    if (orfas.length > 0) {
      await d.armazenamento.apagar(orfas);
      d.log("exportacoes_orfas_apagadas", { quantidade: orfas.length });
    }
    // Pedido que ficou parado em `gerando` por mais de 10 minutos volta a ser gerado.
    await gerarPendentes(contexto);
  };

  return {
    gerarUm,
    rotinas: { gerar_exportacoes: gerarExportacoes, expirar_exportacoes: expirarExportacoes },
  };
}
