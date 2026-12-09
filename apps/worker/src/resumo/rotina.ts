/**
 * A rotina `resumo_da_manha` (spec 013), disparada pelo pg_cron de segunda a sexta. Para cada pessoa
 * da equipe: monta os fatos pelo banco, pede o texto à 017 (que cai no texto de reserva sozinha),
 * junta a lista com os links que o sistema mesmo montou e entrega pelo Mensageiro.
 *
 * Pode rodar duas vezes no mesmo dia: o texto fica gravado por pessoa e dia, a mensagem tem chave
 * `resumo:{pessoa}:{dia}` e quem já tem mensagem nem volta da consulta. Uma pessoa que falha não
 * segura as outras; no fim a rotina pede nova tentativa e só as que faltam são refeitas.
 */
import type { Mensageiro } from "@conforma/dominio/mensagem";
import {
  diaDeBrasilia,
  ehDiaUtil,
  fatosParaIA,
  listaDoResumo,
  resumoVazio,
  textoDoResumo,
} from "@conforma/dominio/resumo";
import { ErroTemporario, type Registrador, type Rotinas } from "../fila.ts";
import type { DependenciasDoResumo, DestinatarioDoResumo } from "./portas.ts";

export type ContextoDoResumo = DependenciasDoResumo & {
  mensageiro: Mensageiro;
  agora: () => Date;
  log: Registrador;
};

const VALIDADE_DO_DESCADASTRO_DIAS = 180;
const GUARDA_DOS_RESUMOS_DIAS = 90;
const ESPERA_DA_REPETICAO_SEGUNDOS = 300;

function assuntoDoDia(dia: string): string {
  const [ano, mes, d] = dia.split("-");
  return `Resumo da manhã de ${d}/${mes}/${ano}`;
}

/** Devolve true se a mensagem saiu, false se a pessoa não tinha o que receber. */
async function resumirUmaPessoa(
  c: ContextoDoResumo,
  pessoa: DestinatarioDoResumo,
  dia: string,
): Promise<boolean> {
  const fatos = await c.repo.fatos(pessoa.escritorioId, pessoa.usuarioId, dia);
  if (!fatos) return false;

  let resumoId: string;
  let textoDaIa: string;
  if (pessoa.resumoGravado) {
    // Uma tentativa anterior parou antes de entregar: o texto já existe e a IA não é chamada de novo.
    resumoId = pessoa.resumoGravado.id;
    textoDaIa = pessoa.resumoGravado.texto;
  } else {
    if (resumoVazio(fatos)) return false;
    const { pedido, valores } = fatosParaIA(fatos);
    const redigido = await c.redigir(pedido, valores, pessoa.escritorioId);
    textoDaIa = redigido.texto;
    resumoId = await c.repo.gravar({
      escritorioId: pessoa.escritorioId,
      usuarioId: pessoa.usuarioId,
      dia,
      texto: redigido.texto,
      origem: redigido.origem,
      modelo: redigido.modelo,
      motivo: redigido.motivo,
    });
  }

  const base = c.urlPublica();
  const canal = pessoa.whatsappLigado ? "whatsapp" : "email";
  let linkDeDescadastro: string | null = null;
  if (canal === "email") {
    const token = c.novoToken();
    const guardado = await c.repo.criarDescadastro(
      pessoa.escritorioId,
      pessoa.usuarioId,
      c.hashDoToken(token),
      VALIDADE_DO_DESCADASTRO_DIAS,
    );
    if (guardado) linkDeDescadastro = `${base}/descadastro?token=${encodeURIComponent(token)}`;
  }

  const { mensagemId } = await c.mensageiro.enfileirar({
    escritorioId: pessoa.escritorioId,
    tipo: "resumo_manha",
    destino: { membroUsuarioId: pessoa.usuarioId },
    preferencia: canal,
    assunto: assuntoDoDia(dia),
    texto: textoDoResumo({
      textoDaIa,
      lista: listaDoResumo(fatos, pessoa.papel),
      enderecoBase: base,
      linkDeDescadastro,
    }),
    chaveDeduplicacao: `resumo:${pessoa.escritorioId}:${pessoa.usuarioId}:${dia}`,
  });
  await c.repo.ligarAMensagem(resumoId, mensagemId);
  return true;
}

export function rotinaDoResumo(c: ContextoDoResumo): Rotinas {
  return {
    async resumo_da_manha(ctx) {
      const dia = diaDeBrasilia(c.agora());
      if (!ehDiaUtil(dia)) {
        ctx.log("resumo_fora_de_dia_util", { dia });
        return;
      }

      let enviados = 0;
      let semNovidade = 0;
      let falhas = 0;
      for (const pessoa of await c.repo.destinatarios(dia)) {
        if (!pessoa.emailLigado && !pessoa.whatsappLigado) {
          semNovidade += 1;
          continue;
        }
        try {
          if (await resumirUmaPessoa(c, pessoa, dia)) enviados += 1;
          else semNovidade += 1;
        } catch (erro) {
          falhas += 1;
          // Sem a mensagem do erro: ela pode trazer texto de cliente.
          ctx.log("resumo_pessoa_falhou", {
            tipoDoErro: erro instanceof Error ? erro.name : typeof erro,
          });
        }
      }
      const apagados = await c.repo.apagarAntigos(GUARDA_DOS_RESUMOS_DIAS);
      ctx.log("resumo_da_manha", { dia, enviados, semNovidade, falhas, apagados });
      if (falhas > 0) {
        throw new ErroTemporario(`resumo: ${falhas} falharam`, ESPERA_DA_REPETICAO_SEGUNDOS);
      }
    },
  };
}
