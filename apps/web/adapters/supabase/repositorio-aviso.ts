import type { Database, Json } from "./tipos-banco";
import {
  RecusaDoAviso,
  type AvisoComTextoDoBanco,
  type AvisoDoBanco,
  type ContextoDoAviso,
  type ItemDaEntrada,
  type RepositorioDoAviso,
} from "@/server/aviso/portas";
import type { DadosDaNota } from "@/shared/contratos/v1-aviso";
import { conferir } from "./erros-do-banco";
import { clienteDoServidor } from "./servidor";

type Funcoes = Database["public"]["Functions"];
/** O gerador de tipos não marca argumento nulo; a função SQL aceita `null` nestes campos. */
type ComNulos<T, K extends keyof T> = Omit<T, K> & { [C in K]: T[C] | null };

const RECUSAS: Record<string, RecusaDoAviso["codigo"]> = {
  cliente_inativo: "CLIENTE_INATIVO",
  contato_nao_recebe_avisos: "CONTATO_NAO_RECEBE_AVISOS",
  contato_sem_canal: "CONTATO_SEM_CANAL",
  nada_para_avisar: "NADA_PARA_AVISAR",
  itens_invalidos: "ITENS_INVALIDOS",
};

/** Os itens vão ao banco como JSON; só ids. */
const comoJson = (itens: ItemDaEntrada[]): Json =>
  itens.map((i) => ({ causaId: i.causaId, ...(i.notaIds ? { notaIds: i.notaIds } : {}) }));

/** As funções do banco devolvem JSON já no formato da API; aqui só se dá o tipo. */
export function criarRepositorioDoAviso(): RepositorioDoAviso {
  return {
    async dadosDaNota(notaId) {
      const banco = await clienteDoServidor();
      const dados = conferir(await banco.rpc("dados_da_nota", { p_nota: notaId }));
      return (dados as DadosDaNota | null) ?? null;
    },

    async registrarCpfExibido(notaId) {
      const banco = await clienteDoServidor();
      return conferir(await banco.rpc("registrar_cpf_exibido", { p_nota: notaId })) === true;
    },

    async contexto(clienteId, contatoId, itens) {
      const banco = await clienteDoServidor();
      const dados = conferir(
        await banco.rpc("contexto_do_aviso", {
          p_cliente: clienteId,
          p_contato: contatoId,
          p_itens: comoJson(itens),
        }),
      );
      return (dados as ContextoDoAviso | null) ?? null;
    },

    async avisadasRecentemente(contatoId, itens) {
      const banco = await clienteDoServidor();
      const total = conferir(
        await banco.rpc("avisadas_recentemente", {
          p_contato: contatoId,
          p_itens: comoJson(itens),
        }),
      );
      return total ?? 0;
    },

    async criar(aviso) {
      const banco = await clienteDoServidor();
      const args: ComNulos<Funcoes["criar_aviso"]["Args"], "p_modelo" | "p_motivo_reserva"> = {
        p_cliente: aviso.clienteId,
        p_contato: aviso.contatoId,
        p_canal: aviso.canal,
        p_assunto: aviso.assunto,
        p_texto: aviso.texto,
        p_origem: aviso.origem,
        p_editado: aviso.editado,
        p_modelo: aviso.modelo,
        p_motivo_reserva: aviso.motivoReserva,
        p_itens: comoJson(aviso.itens),
        p_id_requisicao: aviso.idRequisicao,
      };
      const { data, error } = await banco.rpc(
        "criar_aviso",
        args as Funcoes["criar_aviso"]["Args"],
      );
      // A mensagem do banco é um código fixo (nunca o valor de um campo); só ela é lida aqui.
      const recusa =
        error?.code === "P0001" || error?.code === "22023" ? RECUSAS[error.message] : undefined;
      if (recusa) throw new RecusaDoAviso(recusa);
      return conferir({ data, error }) ?? null;
    },

    async listar(filtro) {
      const banco = await clienteDoServidor();
      const args: ComNulos<
        Funcoes["listar_avisos"]["Args"],
        "p_cliente" | "p_causa" | "p_nota" | "p_situacao"
      > = {
        p_cliente: filtro.clienteId ?? null,
        p_causa: filtro.causaId ?? null,
        p_nota: filtro.notaId ?? null,
        p_situacao: filtro.situacao ?? null,
        p_pagina: filtro.pagina,
        p_por_pagina: filtro.porPagina,
      };
      const dados = conferir(
        await banco.rpc("listar_avisos", args as Funcoes["listar_avisos"]["Args"]),
      ) as { total: number; itens: AvisoDoBanco[] };
      return dados;
    },

    async detalhe(avisoId) {
      const banco = await clienteDoServidor();
      const dados = conferir(await banco.rpc("detalhe_do_aviso", { p_aviso: avisoId }));
      return (dados as AvisoComTextoDoBanco | null) ?? null;
    },
  };
}
