import type {
  Assinaturas,
  AssinaturaCompleta,
  CobrancaLinha,
  EventosDoAsaas,
  LeituraDoPlano,
  PlanoLinha,
} from "@/server/plano/portas";
import type { CodigoPlano } from "@/shared/contratos/v1-plano";
import { clienteAdmin } from "./admin";
import { conferir } from "./erros-do-banco";
import { clienteDoServidor } from "./servidor";
import type { Database } from "./tipos-banco";

type LinhaPlano = Database["public"]["Tables"]["plano"]["Row"];
type LinhaAssinatura = Database["public"]["Tables"]["assinatura"]["Row"];
type LinhaCobranca = Database["public"]["Tables"]["cobranca"]["Row"];

const paraPlano = (l: LinhaPlano): PlanoLinha => ({
  codigo: l.codigo as CodigoPlano,
  nome: l.nome,
  limiteCnpjs: l.limite_cnpjs,
  limitePessoas: l.limite_pessoas,
  precoCentavos: l.preco_centavos,
  recursos: l.recursos,
  ordem: l.ordem,
});

const paraAssinatura = (
  l: Omit<LinhaAssinatura, "asaas_cliente_id" | "asaas_assinatura_id" | "atualizada_em">,
) => ({
  escritorioId: l.escritorio_id,
  plano: l.plano as CodigoPlano,
  situacao: l.situacao,
  testeAte: l.teste_ate,
  planoProximo: l.plano_proximo as CodigoPlano | null,
  proximoVencimento: l.proximo_vencimento,
  canceladaEm: l.cancelada_em,
  apagarEm: l.apagar_em,
});

const paraCobranca = (l: Omit<LinhaCobranca, "asaas_id" | "escritorio_id">): CobrancaLinha => ({
  id: l.id,
  valorCentavos: l.valor_centavos,
  vencimento: l.vencimento,
  situacao: l.situacao,
  forma: l.forma,
  linkFatura: l.link_fatura,
  pagaEm: l.paga_em,
});

const COLUNAS_DA_ASSINATURA =
  "escritorio_id, plano, situacao, teste_ate, plano_proximo, proximo_vencimento, cancelada_em, apagar_em";
const COLUNAS_DA_COBRANCA = "id, valor_centavos, vencimento, situacao, forma, link_fatura, paga_em";

/** Com a sessão da pessoa: o GRANT esconde os ids do Asaas e o RLS esconde fatura de quem não é dono. */
export function criarLeituraDoPlano(): LeituraDoPlano {
  return {
    async planos() {
      const banco = await clienteDoServidor();
      const linhas = conferir(await banco.from("plano").select("*").order("ordem")) ?? [];
      return linhas.map(paraPlano);
    },

    async assinatura(escritorioId) {
      const banco = await clienteDoServidor();
      const linha = conferir(
        await banco
          .from("assinatura")
          .select(COLUNAS_DA_ASSINATURA)
          .eq("escritorio_id", escritorioId)
          .maybeSingle(),
      );
      return linha ? paraAssinatura(linha) : null;
    },

    async uso(escritorioId) {
      const banco = await clienteDoServidor();
      const linha = conferir(await banco.rpc("uso_do_plano", { escritorio: escritorioId }))?.[0];
      return { cnpjs: linha?.cnpjs ?? 0, pessoas: linha?.pessoas ?? 0 };
    },

    async cobrancas(escritorioId, pagina, porPagina) {
      const banco = await clienteDoServidor();
      const inicio = (pagina - 1) * porPagina;
      const resposta = await banco
        .from("cobranca")
        .select(COLUNAS_DA_COBRANCA, { count: "exact" })
        .eq("escritorio_id", escritorioId)
        .order("vencimento", { ascending: false })
        .range(inicio, inicio + porPagina - 1);
      const linhas = conferir(resposta) ?? [];
      return { itens: linhas.map(paraCobranca), total: resposta.count ?? linhas.length };
    },
  };
}

/** Com a service_role: a rota já conferiu que quem chama é dono deste escritório. */
export function criarAssinaturasPeloServidor(): Assinaturas {
  return {
    async carregar(escritorioId) {
      const linha = conferir(
        await clienteAdmin()
          .from("assinatura")
          .select("*")
          .eq("escritorio_id", escritorioId)
          .maybeSingle(),
      );
      if (!linha) return null;
      const completa: AssinaturaCompleta = {
        ...paraAssinatura(linha),
        asaasClienteId: linha.asaas_cliente_id,
        asaasAssinaturaId: linha.asaas_assinatura_id,
      };
      return completa;
    },

    async guardar(escritorioId, campos) {
      const mudanca: Database["public"]["Tables"]["assinatura"]["Update"] = {};
      if (campos.plano !== undefined) mudanca.plano = campos.plano;
      if (campos.situacao !== undefined) mudanca.situacao = campos.situacao;
      if (campos.planoProximo !== undefined) mudanca.plano_proximo = campos.planoProximo;
      if (campos.proximoVencimento !== undefined) {
        mudanca.proximo_vencimento = campos.proximoVencimento;
      }
      if (campos.canceladaEm !== undefined) mudanca.cancelada_em = campos.canceladaEm;
      if (campos.apagarEm !== undefined) mudanca.apagar_em = campos.apagarEm;
      if (campos.asaasClienteId !== undefined) mudanca.asaas_cliente_id = campos.asaasClienteId;
      if (campos.asaasAssinaturaId !== undefined) {
        mudanca.asaas_assinatura_id = campos.asaasAssinaturaId;
      }
      conferir(
        await clienteAdmin().from("assinatura").update(mudanca).eq("escritorio_id", escritorioId),
      );
    },

    async cobrancaAberta(escritorioId) {
      const linha = conferir(
        await clienteAdmin()
          .from("cobranca")
          .select(COLUNAS_DA_COBRANCA)
          .eq("escritorio_id", escritorioId)
          .in("situacao", ["pendente", "vencida"])
          .order("vencimento", { ascending: true })
          .limit(1)
          .maybeSingle(),
      );
      return linha ? paraCobranca(linha) : null;
    },

    async guardarCobranca(escritorioId, c) {
      conferir(
        await clienteAdmin().from("cobranca").upsert(
          {
            escritorio_id: escritorioId,
            asaas_id: c.asaasId,
            valor_centavos: c.valorCentavos,
            vencimento: c.vencimento,
            situacao: c.situacao,
            forma: c.forma,
            link_fatura: c.linkFatura,
            paga_em: c.pagaEm,
          },
          { onConflict: "asaas_id" },
        ),
      );
    },
  };
}

export function criarEventosDoAsaas(): EventosDoAsaas {
  return {
    async registrar({ id, tipo, objetoId }) {
      const banco = clienteAdmin();
      const { error } = await banco.from("evento_asaas").insert({ id, tipo, objeto_id: objetoId });
      if (!error) return { novo: true, processado: false };
      if (error.code !== "23505") conferir({ data: null, error });
      const existente = conferir(
        await banco.from("evento_asaas").select("processado_em").eq("id", id).maybeSingle(),
      );
      if (!existente) throw new Error("evento do Asaas sumiu entre a gravação e a leitura");
      return { novo: false, processado: existente.processado_em !== null };
    },

    async enfileirar(eventoId) {
      conferir(
        await clienteAdmin().rpc("fila_enviar", {
          fila: "cobranca",
          mensagem: { eventoId },
        }),
      );
    },
  };
}
