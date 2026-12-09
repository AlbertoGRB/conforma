/** O banco do módulo de mensagens. O worker usa service_role, então toda consulta filtra por escritório. */
import type { Database } from "../../../web/adapters/supabase/tipos-banco.ts";
import type { ClienteDoBanco } from "../base.ts";
import type {
  ConfigDoNumero,
  LinhaDeMensagem,
  RepositorioMensagens,
  SituacaoDaMensagem,
} from "./portas.ts";

type LinhaDoBanco = Database["public"]["Tables"]["mensagem"]["Row"];
type NumeroDoBanco = Database["public"]["Tables"]["whatsapp_escritorio"]["Row"];

const NO_WHATSAPP: SituacaoDaMensagem[] = ["na_fila", "enviada", "entregue", "lida"];
const JA_ENVIADAS: SituacaoDaMensagem[] = ["enviada", "entregue", "lida"];
const UM_DIA_MS = 24 * 3600 * 1000;

const paraLinha = (l: LinhaDoBanco): LinhaDeMensagem => ({
  id: l.id,
  escritorioId: l.escritorio_id,
  tipo: l.tipo,
  canal: l.canal,
  contatoId: l.contato_id,
  membroUsuarioId: l.membro_usuario_id,
  destinoMascarado: l.destino_mascarado,
  destinoHash: l.destino_hash,
  chaveDeduplicacao: l.chave_deduplicacao,
  assunto: l.assunto,
  texto: l.texto,
  situacao: l.situacao,
  erro: l.erro,
  agendadaPara: new Date(l.agendada_para),
  criadaEm: new Date(l.criada_em),
  enviadaEm: l.enviada_em ? new Date(l.enviada_em) : null,
});

const paraNumero = (n: NumeroDoBanco): ConfigDoNumero => ({
  escritorioId: n.escritorio_id,
  instancia: n.instancia,
  situacao: n.situacao,
  numeroMascarado: n.numero_mascarado,
  tetoDiario: n.teto_diario,
  janelaInicio: n.janela_inicio.slice(0, 5),
  janelaFim: n.janela_fim.slice(0, 5),
  respostaAutomatica: n.resposta_automatica,
  canalAtendimento: n.canal_atendimento,
  caiuEm: n.caiu_em ? new Date(n.caiu_em) : null,
  alertadoEm: n.alertado_em ? new Date(n.alertado_em) : null,
  atualizadoEm: new Date(n.atualizado_em),
});

/** Nunca repassa a mensagem do banco: ela pode trazer o valor de um campo. */
function conferir<T>(resposta: { data: T; error: { code?: string } | null }): T {
  if (resposta.error) {
    throw new Error(`banco recusou a consulta (${resposta.error.code ?? "sem código"})`);
  }
  return resposta.data;
}

export function criarRepositorioMensagens(banco: ClienteDoBanco): RepositorioMensagens {
  return {
    async gravar(nova) {
      const linha = conferir(
        await banco
          .from("mensagem")
          .insert({
            escritorio_id: nova.escritorioId,
            tipo: nova.tipo,
            canal: nova.canal,
            contato_id: nova.contatoId,
            membro_usuario_id: nova.membroUsuarioId,
            destino_mascarado: nova.destinoMascarado,
            destino_hash: nova.destinoHash,
            chave_deduplicacao: nova.chaveDeduplicacao,
            assunto: nova.assunto,
            texto: nova.texto,
            situacao: nova.situacao,
            erro: nova.erro,
            agendada_para: nova.agendadaPara.toISOString(),
          })
          .select("*")
          .single(),
      );
      if (!linha) throw new Error("banco não devolveu a mensagem gravada");
      return paraLinha(linha);
    },

    async obter(id) {
      const linha = conferir(await banco.from("mensagem").select("*").eq("id", id).maybeSingle());
      return linha ? paraLinha(linha) : null;
    },

    async atualizar(id, campos) {
      const mudanca: Database["public"]["Tables"]["mensagem"]["Update"] = {};
      if (campos.canal !== undefined) mudanca.canal = campos.canal;
      if (campos.situacao !== undefined) mudanca.situacao = campos.situacao;
      if (campos.erro !== undefined) mudanca.erro = campos.erro;
      if (campos.agendadaPara) mudanca.agendada_para = campos.agendadaPara.toISOString();
      if (campos.enviadaEm) mudanca.enviada_em = campos.enviadaEm.toISOString();
      if (campos.idExterno) mudanca.id_externo = campos.idExterno;
      conferir(await banco.from("mensagem").update(mudanca).eq("id", id));
    },

    async existeIgualAnterior(m) {
      const candidatas = conferir(
        await banco
          .from("mensagem")
          .select("id, criada_em")
          .eq("escritorio_id", m.escritorioId)
          .eq("destino_hash", m.destinoHash)
          .eq("chave_deduplicacao", m.chaveDeduplicacao)
          .neq("id", m.id)
          .not("situacao", "in", "(descartada,falhou)")
          .gte("criada_em", new Date(m.criadaEm.getTime() - UM_DIA_MS).toISOString()),
      );
      // A mais antiga fica com o envio; empate no mesmo instante se resolve pelo id.
      return (candidatas ?? []).some((c) => {
        const criada = new Date(c.criada_em).getTime();
        return criada < m.criadaEm.getTime() || (criada === m.criadaEm.getTime() && c.id < m.id);
      });
    },

    async existeResposta(escritorioId, destinoHash, chave, desde) {
      const { count, error } = await banco
        .from("mensagem")
        .select("id", { count: "exact", head: true })
        .eq("escritorio_id", escritorioId)
        .eq("destino_hash", destinoHash)
        .eq("chave_deduplicacao", chave)
        .neq("situacao", "descartada")
        .gte("criada_em", desde.toISOString());
      if (error) throw new Error(`banco recusou a consulta (${error.code})`);
      return (count ?? 0) > 0;
    },

    async porIdExterno(escritorioId, idExterno) {
      const linha = conferir(
        await banco
          .from("mensagem")
          .select("*")
          .eq("escritorio_id", escritorioId)
          .eq("id_externo", idExterno)
          .maybeSingle(),
      );
      return linha ? paraLinha(linha) : null;
    },

    async contato(escritorioId, contatoId) {
      const c = conferir(
        await banco
          .from("contato_cliente")
          .select("telefone, email, canal_preferido, recebe_avisos")
          .eq("escritorio_id", escritorioId)
          .eq("id", contatoId)
          .maybeSingle(),
      );
      return c
        ? {
            telefone: c.telefone,
            email: c.email,
            canalPreferido: c.canal_preferido,
            recebeAvisos: c.recebe_avisos,
          }
        : null;
    },

    async emailDoMembro(escritorioId, usuarioId) {
      const membro = conferir(
        await banco
          .from("membro")
          .select("usuario_id")
          .eq("escritorio_id", escritorioId)
          .eq("usuario_id", usuarioId)
          .maybeSingle(),
      );
      if (!membro) return null;
      const { data } = await banco.auth.admin.getUserById(usuarioId);
      return data.user?.email ?? null;
    },

    async canaisDoResumo(escritorioId, usuarioId) {
      const { data, error } = await banco.rpc("canais_do_resumo", {
        p_escritorio: escritorioId,
        p_usuario: usuarioId,
      });
      if (error) throw new Error("canais do resumo indisponíveis");
      const canais = data as { email: string | null; telefone: string | null } | null;
      return canais ? { email: canais.email ?? null, telefone: canais.telefone ?? null } : null;
    },

    async donosDoEscritorio(escritorioId) {
      const donos = conferir(
        await banco
          .from("membro")
          .select("usuario_id")
          .eq("escritorio_id", escritorioId)
          .eq("papel", "dono"),
      );
      return (donos ?? []).map((d) => d.usuario_id);
    },

    async situacaoDaConta(escritorioId) {
      const linha = conferir(
        await banco
          .from("assinatura")
          .select("situacao")
          .eq("escritorio_id", escritorioId)
          .maybeSingle(),
      );
      return linha?.situacao ?? null;
    },

    async configuracao(escritorioId) {
      const n = conferir(
        await banco
          .from("whatsapp_escritorio")
          .select("*")
          .eq("escritorio_id", escritorioId)
          .maybeSingle(),
      );
      return n ? paraNumero(n) : null;
    },

    async configuracaoDaInstancia(instancia) {
      const n = conferir(
        await banco
          .from("whatsapp_escritorio")
          .select("*")
          .eq("instancia", instancia)
          .maybeSingle(),
      );
      return n ? paraNumero(n) : null;
    },

    async numerosParaConferir() {
      const numeros = conferir(
        await banco
          .from("whatsapp_escritorio")
          .select("*")
          .in("situacao", ["conectado", "aguardando_qr", "caiu"]),
      );
      return (numeros ?? []).map(paraNumero);
    },

    async atualizarNumero(escritorioId, campos) {
      const mudanca: Database["public"]["Tables"]["whatsapp_escritorio"]["Update"] = {};
      if (campos.situacao !== undefined) mudanca.situacao = campos.situacao;
      if (campos.numeroMascarado !== undefined) mudanca.numero_mascarado = campos.numeroMascarado;
      if (campos.caiuEm !== undefined) mudanca.caiu_em = campos.caiuEm?.toISOString() ?? null;
      if (campos.alertadoEm !== undefined) {
        mudanca.alertado_em = campos.alertadoEm?.toISOString() ?? null;
      }
      conferir(
        await banco.from("whatsapp_escritorio").update(mudanca).eq("escritorio_id", escritorioId),
      );
    },

    async reservadasNoDia(escritorioId, de, ate) {
      const { count, error } = await banco
        .from("mensagem")
        .select("id", { count: "exact", head: true })
        .eq("escritorio_id", escritorioId)
        .eq("canal", "whatsapp")
        .in("situacao", NO_WHATSAPP)
        .gte("agendada_para", de.toISOString())
        .lt("agendada_para", ate.toISOString());
      if (error) throw new Error(`banco recusou a consulta (${error.code})`);
      return count ?? 0;
    },

    async enviadasNoDia(escritorioId, de, ate) {
      const { count, error } = await banco
        .from("mensagem")
        .select("id", { count: "exact", head: true })
        .eq("escritorio_id", escritorioId)
        .eq("canal", "whatsapp")
        .in("situacao", JA_ENVIADAS)
        .gte("enviada_em", de.toISOString())
        .lt("enviada_em", ate.toISOString());
      if (error) throw new Error(`banco recusou a consulta (${error.code})`);
      return count ?? 0;
    },

    async ultimaReserva(escritorioId) {
      const linha = conferir(
        await banco
          .from("mensagem")
          .select("agendada_para, enviada_em")
          .eq("escritorio_id", escritorioId)
          .eq("canal", "whatsapp")
          .in("situacao", NO_WHATSAPP)
          .order("agendada_para", { ascending: false })
          .limit(1)
          .maybeSingle(),
      );
      return linha ? new Date(linha.enviada_em ?? linha.agendada_para) : null;
    },

    async ultimoEnvio(escritorioId) {
      const linha = conferir(
        await banco
          .from("mensagem")
          .select("enviada_em")
          .eq("escritorio_id", escritorioId)
          .eq("canal", "whatsapp")
          .not("enviada_em", "is", null)
          .order("enviada_em", { ascending: false })
          .limit(1)
          .maybeSingle(),
      );
      return linha?.enviada_em ? new Date(linha.enviada_em) : null;
    },

    async limparArquivoDasFilas(dias) {
      const apagadas = conferir(await banco.rpc("fila_limpar_arquivo", { dias }));
      return apagadas ?? 0;
    },

    async apagarTextoAntigo(dias) {
      const apagadas = conferir(await banco.rpc("mensagem_apagar_texto_antigo", { dias }));
      return apagadas ?? 0;
    },
  };
}
