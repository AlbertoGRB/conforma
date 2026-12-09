import type {
  CamposDeConfig,
  ConfigLinha,
  MensagemLinha,
  RepositorioWhatsapp,
} from "@/server/whatsapp/portas";
import { clienteAdmin } from "./admin";
import { conferir } from "./erros-do-banco";
import { clienteDoServidor } from "./servidor";
import type { Database } from "./tipos-banco";

// A sessão da pessoa só lê estas colunas: o nome da instância e o segredo nunca chegam à tela.
const COLUNAS_DA_CONFIG =
  "situacao, numero_mascarado, teto_diario, janela_inicio, janela_fim, resposta_automatica, canal_atendimento" as const;
const COLUNAS_DA_MENSAGEM =
  "id, tipo, canal, destino_mascarado, situacao, criada_em, enviada_em" as const;

type LinhaDaConfig = Pick<
  Database["public"]["Tables"]["whatsapp_escritorio"]["Row"],
  | "situacao"
  | "numero_mascarado"
  | "teto_diario"
  | "janela_inicio"
  | "janela_fim"
  | "resposta_automatica"
  | "canal_atendimento"
>;

const paraConfig = (l: LinhaDaConfig): ConfigLinha => ({
  situacao: l.situacao,
  numeroMascarado: l.numero_mascarado,
  tetoDiario: l.teto_diario,
  janelaInicio: l.janela_inicio.slice(0, 5),
  janelaFim: l.janela_fim.slice(0, 5),
  respostaAutomatica: l.resposta_automatica,
  canalAtendimento: l.canal_atendimento,
});

export function criarRepositorioWhatsapp(): RepositorioWhatsapp {
  return {
    async configuracao(escritorioId) {
      const banco = await clienteDoServidor();
      const linha = conferir(
        await banco
          .from("whatsapp_escritorio")
          .select(COLUNAS_DA_CONFIG)
          .eq("escritorio_id", escritorioId)
          .maybeSingle(),
      );
      return linha ? paraConfig(linha) : null;
    },

    async atualizarConfiguracao(escritorioId, campos: CamposDeConfig) {
      const banco = await clienteDoServidor();
      const mudanca: Database["public"]["Tables"]["whatsapp_escritorio"]["Update"] = {};
      if (campos.tetoDiario !== undefined) mudanca.teto_diario = campos.tetoDiario;
      if (campos.janelaInicio !== undefined) mudanca.janela_inicio = campos.janelaInicio;
      if (campos.janelaFim !== undefined) mudanca.janela_fim = campos.janelaFim;
      if (campos.respostaAutomatica !== undefined)
        mudanca.resposta_automatica = campos.respostaAutomatica;
      if (campos.canalAtendimento !== undefined)
        mudanca.canal_atendimento = campos.canalAtendimento;
      const linha = conferir(
        await banco
          .from("whatsapp_escritorio")
          .update(mudanca)
          .eq("escritorio_id", escritorioId)
          .select(COLUNAS_DA_CONFIG)
          .maybeSingle(),
      );
      return linha ? paraConfig(linha) : null;
    },

    async mensagens(escritorioId, filtros) {
      const banco = await clienteDoServidor();
      let consulta = banco
        .from("mensagem")
        .select(COLUNAS_DA_MENSAGEM, { count: "exact" })
        .eq("escritorio_id", escritorioId);
      if (filtros.canal) consulta = consulta.eq("canal", filtros.canal);
      if (filtros.situacao) consulta = consulta.eq("situacao", filtros.situacao);
      if (filtros.tipo) consulta = consulta.eq("tipo", filtros.tipo);
      const de = (filtros.pagina - 1) * filtros.porPagina;
      const resposta = await consulta
        .order("criada_em", { ascending: false })
        .order("id", { ascending: true })
        .range(de, de + filtros.porPagina - 1);
      const linhas = conferir(resposta) ?? [];
      const itens: MensagemLinha[] = linhas.map((l) => ({
        id: l.id,
        tipo: l.tipo,
        canal: l.canal,
        destinoMascarado: l.destino_mascarado,
        situacao: l.situacao,
        criadaEm: l.criada_em,
        enviadaEm: l.enviada_em,
      }));
      return { itens, total: resposta.count ?? itens.length };
    },

    async instancia(escritorioId) {
      const linha = conferir(
        await clienteAdmin()
          .from("whatsapp_escritorio")
          .select("instancia, situacao")
          .eq("escritorio_id", escritorioId)
          .maybeSingle(),
      );
      return linha ? { instancia: linha.instancia, situacao: linha.situacao } : null;
    },

    async prepararInstancia({ escritorioId, instancia, segredo, confirmouEm }) {
      const admin = clienteAdmin();
      conferir(
        await admin.from("whatsapp_escritorio").upsert(
          {
            escritorio_id: escritorioId,
            instancia,
            situacao: "aguardando_qr",
            numero_mascarado: null,
            confirmou_dedicado_em: confirmouEm.toISOString(),
            caiu_em: null,
            alertado_em: null,
          },
          { onConflict: "escritorio_id" },
        ),
      );
      conferir(await admin.rpc("whatsapp_guardar_segredo", { escritorio: escritorioId, segredo }));
    },

    async limparInstancia(escritorioId) {
      const admin = clienteAdmin();
      conferir(await admin.rpc("whatsapp_apagar_segredo", { escritorio: escritorioId }));
      conferir(
        await admin
          .from("whatsapp_escritorio")
          .update({
            situacao: "desconectado",
            numero_mascarado: null,
            caiu_em: null,
            alertado_em: null,
          })
          .eq("escritorio_id", escritorioId),
      );
    },

    async enviadasNoDia(escritorioId, de, ate) {
      const resposta = await clienteAdmin()
        .from("mensagem")
        .select("id", { count: "exact", head: true })
        .eq("escritorio_id", escritorioId)
        .eq("canal", "whatsapp")
        .in("situacao", ["enviada", "entregue", "lida"])
        .gte("enviada_em", de.toISOString())
        .lt("enviada_em", ate.toISOString());
      conferir(resposta);
      return resposta.count ?? 0;
    },

    async gravarTeste(escritorioId, m) {
      const linha = conferir(
        await clienteAdmin()
          .from("mensagem")
          .insert({
            escritorio_id: escritorioId,
            tipo: "teste",
            canal: "whatsapp",
            destino_mascarado: m.destinoMascarado,
            destino_hash: m.destinoHash,
            chave_deduplicacao: m.chaveDeduplicacao,
            texto: m.texto,
            situacao: "na_fila",
            agendada_para: m.agendadaPara.toISOString(),
          })
          .select("id")
          .single(),
      );
      if (!linha) throw new Error("banco não devolveu a mensagem de teste");
      return linha.id;
    },

    async segredoDaInstancia(instancia) {
      const linhas = conferir(
        await clienteAdmin().rpc("whatsapp_ler_segredo", { nome_da_instancia: instancia }),
      );
      const linha = linhas?.[0];
      if (!linha) return null;
      try {
        const { segredo } = JSON.parse(linha.segredo) as { segredo?: unknown };
        return typeof segredo === "string" ? { escritorioId: linha.escritorio_id, segredo } : null;
      } catch {
        return null;
      }
    },
  };
}
