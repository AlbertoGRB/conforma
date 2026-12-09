import { compor, dadosValidos, type DadosDoRelatorio } from "@conforma/dominio/relatorio";
import {
  ErroTemporario,
  type ContextoDoConsumidor,
  type Registrador,
  type Rotina,
} from "../fila.ts";
import type {
  ArmazenamentoDoRelatorio,
  GeradorDePdf,
  Marca,
  MotivoDeFalha,
  RepositorioDoRelatorio,
} from "./portas.ts";

const TEMPO_MAXIMO_MS = 45_000;
const TETO_DO_PDF = 5 * 1024 * 1024;
const TETO_DO_LOGO = 1024 * 1024;
const ESPERAS_DO_ARMAZENAMENTO = [30, 60, 120, 240, 480];
const TENTATIVAS_DO_ARMAZENAMENTO = ESPERAS_DO_ARMAZENAMENTO.length;

export type MensagemDoRelatorio = {
  relatorioId: string;
  escritorioId: string;
  idRequisicao: string;
};

type Dependencias = {
  repositorio: RepositorioDoRelatorio;
  armazenamento: ArmazenamentoDoRelatorio;
  gerador: GeradorDePdf;
  agora: () => Date;
  log: Registrador;
  tempoMaximoMs?: number;
};

/** PNG e JPG de até 1 MB; qualquer outra coisa (SVG, arquivo ilegível) fica de fora. */
function tipoDoLogo(bytes: Uint8Array): "png" | "jpg" | null {
  if (bytes.length === 0 || bytes.length > TETO_DO_LOGO) return null;
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47)
    return "png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return "jpg";
  return null;
}

/** Segunda barreira: o logo só vale se estiver na pasta do próprio escritório, sem sair dela por `..`. */
function logoDoEscritorio(caminho: string, escritorioId: string): boolean {
  return caminho.startsWith(`${escritorioId}/`) && !caminho.split("/").includes("..");
}

class TempoEsgotado extends Error {}

function comPrazo<T>(promessa: Promise<T>, ms: number): Promise<T> {
  let relogio: ReturnType<typeof setTimeout> | undefined;
  const prazo = new Promise<never>((_, rejeitar) => {
    relogio = setTimeout(() => rejeitar(new TempoEsgotado()), ms);
  });
  return Promise.race([promessa, prazo]).finally(() => clearTimeout(relogio));
}

export function criarServicoDoRelatorio(d: Dependencias) {
  async function falhar(
    relatorioId: string,
    motivo: MotivoDeFalha,
    extra: Record<string, number> = {},
  ) {
    await d.repositorio.falhar(relatorioId, motivo);
    d.log("relatorio_falhou", { relatorioId, motivo, ...extra });
  }

  async function processar(m: MensagemDoRelatorio, contexto: ContextoDoConsumidor): Promise<void> {
    const ctx = await d.repositorio.contexto(m.relatorioId);
    // Mensagem repetida, de outro escritório ou de relatório que já saiu da fila: confirma e ignora.
    if (!ctx || ctx.escritorioId !== m.escritorioId) return;
    const retomando = ctx.situacao === "gerando";
    if (ctx.situacao !== "na_fila" && !retomando) return;

    if (!ctx.podeEscrever) {
      await falhar(m.relatorioId, "conta_sem_acesso");
      return;
    }
    const iniciado = await d.repositorio.iniciar(m.relatorioId);
    // Quem repete depois de uma falha passageira (tentativa 2 ou mais) segue de onde parou.
    if (!iniciado && !(retomando && contexto.tentativas > 1)) return;

    const inicio = Date.now();
    let dados: DadosDoRelatorio;
    try {
      dados = dadosValidos(ctx.dados);
    } catch {
      await falhar(m.relatorioId, "erro_ao_montar");
      return;
    }

    let logo: Marca["logo"] = null;
    if (dados.escritorio.logoCaminho) {
      if (logoDoEscritorio(dados.escritorio.logoCaminho, m.escritorioId)) {
        const bytes = await d.armazenamento.lerLogo(dados.escritorio.logoCaminho).catch(() => null);
        const tipo = bytes ? tipoDoLogo(bytes) : null;
        if (bytes && tipo) logo = { bytes, tipo };
      } else {
        // Só o código e os ids; o caminho nunca vai para o log.
        d.log("logo_recusado", {
          codigo: "logo_fora_da_pasta",
          relatorioId: m.relatorioId,
          escritorioId: m.escritorioId,
        });
      }
    }

    let pdf: { bytes: Uint8Array; paginas: number; logoOmitido: boolean };
    try {
      pdf = await comPrazo(
        d.gerador.gerar(compor(dados), {
          corHex: dados.escritorio.corHex,
          logo,
          nome: dados.escritorio.nome,
        }),
        d.tempoMaximoMs ?? TEMPO_MAXIMO_MS,
      );
    } catch (erro) {
      await falhar(
        m.relatorioId,
        erro instanceof TempoEsgotado ? "tempo_esgotado" : "erro_ao_montar",
      );
      return;
    }
    if (pdf.bytes.length > TETO_DO_PDF) {
      await falhar(m.relatorioId, "pdf_grande_demais", { tamanho: pdf.bytes.length });
      return;
    }

    const caminho = `${m.escritorioId}/${ctx.clienteId}/${m.relatorioId}.pdf`;
    try {
      await d.armazenamento.gravar(caminho, pdf.bytes);
    } catch {
      if (contexto.tentativas >= TENTATIVAS_DO_ARMAZENAMENTO) {
        await falhar(m.relatorioId, "armazenamento");
        return;
      }
      const espera =
        ESPERAS_DO_ARMAZENAMENTO[Math.min(contexto.tentativas, TENTATIVAS_DO_ARMAZENAMENTO) - 1];
      throw new ErroTemporario("armazenamento indisponível", espera ?? 30);
    }

    const omitiu = pdf.logoOmitido || (dados.escritorio.logoCaminho !== null && logo === null);
    const dadosDeSaida: DadosDoRelatorio = omitiu
      ? {
          ...dados,
          escritorio: { ...dados.escritorio, logoCaminho: null },
          avisos: dados.avisos.includes("logo_omitido")
            ? dados.avisos
            : [...dados.avisos, "logo_omitido"],
        }
      : dados;
    const duracaoMs = Date.now() - inicio;
    await d.repositorio.concluir(
      m.relatorioId,
      { caminho, tamanho: pdf.bytes.length, paginas: pdf.paginas, duracaoMs },
      dadosDeSaida,
    );
    d.log("relatorio_gerado", {
      relatorioId: m.relatorioId,
      escritorioId: m.escritorioId,
      situacao: "pronto",
      tamanho: pdf.bytes.length,
      paginas: pdf.paginas,
      duracaoMs,
    });
  }

  /** Retenção: tira do Storage o PDF de mais de 12 meses e só então marca no banco. */
  const limparRelatorios: Rotina = async () => {
    const vencidos = await d.repositorio.limpar(500);
    if (vencidos.length > 0) {
      await d.armazenamento.apagar(vencidos.map((v) => v.caminho));
      await d.repositorio.marcarApagados(vencidos.map((v) => v.relatorioId));
      d.log("relatorios_apagados", { quantidade: vencidos.length });
    }
    // PDF sem linha (cliente apagado, escritório cancelado, remoção que falhou): só pela API do Storage.
    const orfaos = await d.repositorio.orfaos(500);
    if (orfaos.length > 0) {
      await d.armazenamento.apagar(orfaos);
      d.log("relatorios_orfaos_apagados", { quantidade: orfaos.length });
    }
  };

  return { processar, rotinas: { limpar_relatorios: limparRelatorios } };
}
