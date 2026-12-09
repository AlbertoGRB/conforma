import { podeDescer, podeEscrever } from "@conforma/dominio/plano";
import type { z } from "zod";
import { ErroDoAsaas, type PortaAsaas } from "@/adapters/asaas/cliente";
import {
  PLANO_RECOMENDADO,
  type Cobranca,
  type Conta,
  type FaturaCriada,
  type PainelDoPlano,
  type Plano,
  type assinarEntrada,
  type listarCobrancasConsulta,
  type trocarPlanoEntrada,
} from "@/shared/contratos/v1-plano";
import { dependencias } from "../dependencias";
import { ErroDeRota } from "../erros";
import type { Contexto } from "../portas";
import { paginar } from "../respostas";
import { dependenciasDoPlano } from "./dependencias";
import type {
  AssinaturaCompleta,
  AssinaturaLinha,
  CobrancaLinha,
  DependenciasDoPlano,
  PlanoLinha,
} from "./portas";

const DIAS_ATE_APAGAR = 90;
const DIA_MS = 24 * 60 * 60 * 1000;

const paraPlano = (p: PlanoLinha): Plano => ({
  codigo: p.codigo,
  nome: p.nome,
  limiteCnpjs: p.limiteCnpjs,
  limitePessoas: p.limitePessoas,
  precoCentavos: p.precoCentavos,
  recursos: p.recursos,
  recomendado: p.codigo === PLANO_RECOMENDADO,
});

const paraCobranca = (c: CobrancaLinha): Cobranca => ({
  id: c.id,
  valorCentavos: c.valorCentavos,
  vencimento: c.vencimento,
  situacao: c.situacao,
  forma: c.forma,
  linkFatura: c.linkFatura,
  pagaEm: c.pagaEm,
});

/** Dia de Brasília como AAAA-MM-DD, o formato de data do Asaas. */
function dataDeBrasilia(instante: Date): string {
  return new Date(instante.getTime() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** Asaas fora do ar não bloqueia nada: só a ação pedida falha, com uma mensagem que manda tentar de novo. */
async function noAsaas<T>(chamada: (asaas: PortaAsaas) => Promise<T>, d: DependenciasDoPlano) {
  try {
    return await chamada(d.asaas());
  } catch (erro) {
    if (erro instanceof ErroDoAsaas) {
      throw new ErroDeRota(
        "ERRO_INTERNO",
        erro.temporario
          ? "O serviço de pagamento não respondeu. Tente de novo em instantes."
          : "O serviço de pagamento recusou o pedido. Tente de novo em instantes ou fale com o suporte.",
      );
    }
    throw erro;
  }
}

function recusa(mensagem: string, campo: string, codigo: string): ErroDeRota {
  return new ErroDeRota("REGRA_DE_NEGOCIO", mensagem, [{ campo, codigo }]);
}

const semPreco = () =>
  recusa("Esse plano ainda está com o preço em definição.", "plano", "PRECO_EM_DEFINICAO");

async function carregarAssinatura(ctx: Contexto, d: DependenciasDoPlano) {
  const assinatura = await d.assinaturas.carregar(ctx.escritorioId);
  if (!assinatura) throw new ErroDeRota("NAO_ENCONTRADO", "Assinatura não encontrada.");
  return assinatura;
}

async function montarConta(ctx: Contexto, assinatura: AssinaturaLinha): Promise<Conta> {
  const base = await dependencias();
  const situacao = await base.conta.situacao(ctx.escritorioId);
  return {
    plano: assinatura.plano,
    situacao,
    testeAte: assinatura.testeAte,
    proximoVencimento: assinatura.proximoVencimento,
    planoProximo: assinatura.planoProximo,
    somenteLeitura: !podeEscrever(situacao),
  };
}

/* ---------- Leitura ---------- */

export async function obterPainel(ctx: Contexto): Promise<PainelDoPlano> {
  const d = await dependenciasDoPlano();
  const [planos, assinatura, uso] = await Promise.all([
    d.leitura.planos(),
    d.leitura.assinatura(ctx.escritorioId),
    d.leitura.uso(ctx.escritorioId),
  ]);
  const atual = planos.find((p) => p.codigo === assinatura?.plano);
  if (!assinatura || !atual) throw new ErroDeRota("NAO_ENCONTRADO", "Assinatura não encontrada.");
  return {
    conta: await montarConta(ctx, assinatura),
    plano: paraPlano(atual),
    uso,
    planos: planos.map(paraPlano),
  };
}

export async function listarCobrancas(
  ctx: Contexto,
  consulta: z.output<typeof listarCobrancasConsulta>,
) {
  const d = await dependenciasDoPlano();
  const { itens, total } = await d.leitura.cobrancas(
    ctx.escritorioId,
    consulta.pagina,
    consulta.porPagina,
  );
  return {
    cobrancas: itens.map(paraCobranca),
    paginacao: paginar(total, consulta.pagina, consulta.porPagina),
  };
}

/* ---------- Assinar ---------- */

export async function assinar(
  ctx: Contexto,
  entrada: z.output<typeof assinarEntrada>,
): Promise<FaturaCriada> {
  const [base, d] = await Promise.all([dependencias(), dependenciasDoPlano()]);
  const planos = await d.leitura.planos();
  const plano = planos.find((p) => p.codigo === entrada.plano);
  if (!plano)
    throw new ErroDeRota("VALIDACAO", "Plano inválido.", [
      { campo: "plano", codigo: "invalid_value" },
    ]);
  if (plano.precoCentavos === null) throw semPreco();

  const assinatura = await carregarAssinatura(ctx, d);
  const recomecando = assinatura.situacao === "cancelada";

  // Quem já assinou e clica de novo (duas abas, duplo clique) recebe a fatura que está aberta.
  if (assinatura.asaasAssinaturaId && !recomecando) {
    const aberta = await d.assinaturas.cobrancaAberta(ctx.escritorioId);
    if (aberta) return { faturaUrl: aberta.linkFatura };
    throw recusa("Sua assinatura já está ativa e em dia.", "plano", "ASSINATURA_ATIVA");
  }

  const [escritorio, usuario] = await Promise.all([
    base.escritorios.obter(ctx.escritorioId),
    base.sessao.usuarioAtual(),
  ]);
  const email = escritorio?.emailContato ?? usuario?.email;
  if (!escritorio || !email) throw new ErroDeRota("NAO_ENCONTRADO", "Escritório não encontrado.");

  const agora = base.agora();
  // Quem assina durante o teste só paga quando ele acaba.
  const testeAte = new Date(assinatura.testeAte);
  const primeiroVencimento = dataDeBrasilia(
    assinatura.situacao === "teste" && testeAte > agora ? testeAte : agora,
  );

  const faturaUrl = await noAsaas(async (asaas) => {
    const clienteId =
      assinatura.asaasClienteId ??
      (await asaas.criarCliente({ nome: escritorio.nome, cnpj: escritorio.cnpj, email })).id;
    const criada = await asaas.criarAssinatura({
      clienteId,
      valorCentavos: plano.precoCentavos!,
      primeiroVencimento,
      descricao: `Conforma - plano ${plano.nome}`,
      referencia: ctx.escritorioId,
    });
    await d.assinaturas.guardar(ctx.escritorioId, {
      plano: plano.codigo,
      planoProximo: null,
      asaasClienteId: clienteId,
      asaasAssinaturaId: criada.id,
      proximoVencimento: primeiroVencimento,
      // Cancelada que volta fica só leitura até a primeira fatura ser paga.
      ...(recomecando ? { situacao: "suspensa" as const, canceladaEm: null, apagarEm: null } : {}),
    });
    const primeira = await asaas.primeiraCobrancaDaAssinatura(criada.id);
    if (!primeira) throw new ErroDoAsaas("Assinatura sem fatura.", null, true);
    await d.assinaturas.guardarCobranca(ctx.escritorioId, {
      asaasId: primeira.id,
      valorCentavos: primeira.valorCentavos,
      vencimento: primeira.vencimento,
      situacao: primeira.situacao,
      forma: primeira.forma,
      linkFatura: primeira.linkFatura,
      pagaEm: primeira.pagaEm,
    });
    return primeira.linkFatura;
  }, d);
  return { faturaUrl };
}

/* ---------- Trocar de plano ---------- */

export async function trocarPlano(
  ctx: Contexto,
  entrada: z.output<typeof trocarPlanoEntrada>,
): Promise<Conta> {
  const d = await dependenciasDoPlano();
  const [planos, assinatura] = await Promise.all([d.leitura.planos(), carregarAssinatura(ctx, d)]);
  const novo = planos.find((p) => p.codigo === entrada.plano);
  const atual = planos.find((p) => p.codigo === assinatura.plano);
  if (!novo || !atual)
    throw new ErroDeRota("VALIDACAO", "Plano inválido.", [
      { campo: "plano", codigo: "invalid_value" },
    ]);
  if (assinatura.situacao === "cancelada") {
    throw recusa(
      "A conta foi cancelada. Assine de novo para trocar de plano.",
      "conta",
      "CONTA_SUSPENSA",
    );
  }

  const comAssinatura = assinatura.asaasAssinaturaId !== null;
  if (novo.codigo === atual.codigo) {
    // Escolher o plano que já tem desfaz a descida agendada.
    if (assinatura.planoProximo) await desfazerDescida(ctx, d, assinatura, atual);
  } else if (novo.ordem > atual.ordem) {
    if (comAssinatura) await mudarValor(d, assinatura, novo);
    await d.assinaturas.guardar(ctx.escritorioId, { plano: novo.codigo, planoProximo: null });
  } else {
    const uso = await d.leitura.uso(ctx.escritorioId);
    const { pode, sobram } = podeDescer(uso, novo);
    if (!pode) throw recusaDeDescida(novo.nome, sobram);
    if (comAssinatura) {
      // Vale no ciclo seguinte: o worker troca o plano quando a próxima fatura é gerada.
      await mudarValor(d, assinatura, novo);
      await d.assinaturas.guardar(ctx.escritorioId, { planoProximo: novo.codigo });
    } else {
      await d.assinaturas.guardar(ctx.escritorioId, { plano: novo.codigo, planoProximo: null });
    }
  }
  return montarConta(ctx, await carregarAssinatura(ctx, d));
}

async function mudarValor(
  d: DependenciasDoPlano,
  assinatura: AssinaturaCompleta,
  plano: PlanoLinha,
) {
  if (plano.precoCentavos === null) throw semPreco();
  await noAsaas(
    (asaas) => asaas.mudarValorDaAssinatura(assinatura.asaasAssinaturaId!, plano.precoCentavos!),
    d,
  );
}

async function desfazerDescida(
  ctx: Contexto,
  d: DependenciasDoPlano,
  assinatura: AssinaturaCompleta,
  atual: PlanoLinha,
) {
  if (assinatura.asaasAssinaturaId && atual.precoCentavos !== null)
    await mudarValor(d, assinatura, atual);
  await d.assinaturas.guardar(ctx.escritorioId, { planoProximo: null });
}

function recusaDeDescida(nome: string, sobram: { cnpjs: number; pessoas: number }): ErroDeRota {
  const partes = [
    sobram.cnpjs > 0 ? `${sobram.cnpjs} ${sobram.cnpjs === 1 ? "CNPJ" : "CNPJs"}` : null,
    sobram.pessoas > 0 ? `${sobram.pessoas} ${sobram.pessoas === 1 ? "pessoa" : "pessoas"}` : null,
  ].filter(Boolean);
  const detalhes = [
    ...(sobram.cnpjs > 0 ? [{ campo: "cnpjs", codigo: "LIMITE_DO_PLANO" }] : []),
    ...(sobram.pessoas > 0 ? [{ campo: "pessoas", codigo: "LIMITE_DO_PLANO" }] : []),
  ];
  return new ErroDeRota(
    "REGRA_DE_NEGOCIO",
    `Para descer para o plano ${nome}, libere ${partes.join(" e ")} antes.`,
    detalhes,
  );
}

/* ---------- Cancelar ---------- */

/** O motivo da tela é validado na rota e descartado: não há onde guardar, e ninguém deve precisar dele. */
export async function cancelar(ctx: Contexto): Promise<Conta> {
  const [base, d] = await Promise.all([dependencias(), dependenciasDoPlano()]);
  const assinatura = await carregarAssinatura(ctx, d);
  if (assinatura.situacao !== "cancelada") {
    if (assinatura.asaasAssinaturaId) {
      await noAsaas((asaas) => asaas.cancelarAssinatura(assinatura.asaasAssinaturaId!), d);
    }
    const agora = base.agora();
    await d.assinaturas.guardar(ctx.escritorioId, {
      situacao: "cancelada",
      canceladaEm: agora.toISOString(),
      apagarEm: new Date(agora.getTime() + DIAS_ATE_APAGAR * DIA_MS).toISOString(),
      planoProximo: null,
    });
  }
  return montarConta(ctx, await carregarAssinatura(ctx, d));
}
