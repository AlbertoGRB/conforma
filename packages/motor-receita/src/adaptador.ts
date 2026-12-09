import type {
  Calculo,
  Decimal,
  EntradaBaseNfe,
  EntradaBaseNfse,
  ErroMotor,
  MotorCalculo,
  NomeMotor,
  OperacaoRegimeGeral,
  OperacaoSimples,
  Resposta,
  VersaoMotor,
} from "@conforma/dominio/motor";
import type { z } from "zod";
import { lerConfig, type ConfigMotor } from "./config.ts";
import { ErroEntrada, lerJson, serializarEntrada } from "./json-sem-perda.ts";
import {
  ErroContrato,
  descreverFalhaDeSchema,
  mapearRegime,
  mapearSimples,
  ponteiroParaCampo,
} from "./mapeamento.ts";
import { mensagemDeXml, mensagemGeral } from "./mensagem-motor.ts";
import * as schemas from "./schemas.ts";
import {
  Transporte,
  dependenciasPadrao,
  type Dependencias,
  type Pedido,
  type ResultadoHttp,
} from "./transporte.ts";

const LIMITE_XML_BYTES = 5 * 1024 * 1024;
const LIMITE_ITENS = 990;
const CACHE_VERSAO_MS = 60_000;
// Cache lido há mais que isto não prova que o motor ainda é o mesmo: depois da chamada a versão
// é relida, porque um deploy no meio do caminho trocaria o motor sem o adaptador saber.
const CACHE_RECENTE_MS = 5_000;
const PREFIXO_REGIME = "/api/calculadora";

type Falha = { ok: false; erro: ErroMotor; erros?: ErroMotor[] };
type Interpretacao<T> = { ok: true; dados: T } | Falha;

interface OpcoesChamada {
  xml?: boolean; // mensagens de erro podem trazer valor de campo do XML
  consulta?: boolean; // consulta NFS-e: 404 é "não existe" (NEGOCIO); nas demais rotas é CONTRATO
}

function recusa(erro: ErroMotor, erros?: ErroMotor[]): Falha {
  return erros ? { ok: false, erro, erros } : { ok: false, erro };
}

function recusaVarios(erros: ErroMotor[]): Falha {
  return recusa(erros[0] as ErroMotor, erros);
}

function entradaInvalida(codigo: string, mensagem: string): Falha {
  return recusa({ tipo: "ENTRADA_INVALIDA", codigo, mensagem });
}

export function criarMotorReceita(
  config: ConfigMotor = lerConfig(),
  deps: Dependencias = dependenciasPadrao,
): MotorCalculo {
  const transporte = new Transporte(config, deps);
  const cacheVersao = new Map<NomeMotor, { versao: VersaoMotor; lidoEm: number; expira: number }>();
  const leituraEmVoo = new Map<NomeMotor, Promise<Resposta<VersaoMotor>>>();

  function falha<T>(erro: ErroMotor, erros?: ErroMotor[], versaoMotor?: VersaoMotor): Resposta<T> {
    const r: Resposta<T> = { ok: false, erro, erros: erros ?? [erro] };
    if (versaoMotor) r.versao = versaoMotor;
    return r;
  }

  function contrato(detalhe: string): ErroMotor {
    return { tipo: "CONTRATO", codigo: "RESPOSTA_FORA_DO_CONTRATO", mensagem: detalhe };
  }

  function lerCorpo(texto: string): Interpretacao<unknown> {
    try {
      return { ok: true, dados: lerJson(texto) };
    } catch {
      return recusa({
        tipo: "CONTRATO",
        codigo: "RESPOSTA_NAO_JSON",
        mensagem: "O motor devolveu um corpo que não é JSON.",
      });
    }
  }

  function validar<S extends z.ZodType>(schema: S, json: unknown): Interpretacao<z.infer<S>> {
    const r = schema.safeParse(json);
    return r.success
      ? { ok: true, dados: r.data }
      : recusa(contrato(descreverFalhaDeSchema(r.error)));
  }

  function erros422(json: unknown, xml: boolean): ErroMotor[] {
    const p = schemas.problema.safeParse(json);
    const texto = (valor: string | undefined) =>
      valor === undefined ? undefined : xml ? mensagemDeXml(valor) : mensagemGeral(valor);
    const generico = (mensagem: string): ErroMotor[] => [
      { tipo: "NEGOCIO", codigo: "HTTP_422", mensagem },
    ];
    if (!p.success) return generico("O motor recusou a operação.");
    const lista = p.data.errors ?? [];
    if (lista.length === 0) {
      return generico(texto(p.data.detail ?? p.data.title) ?? "O motor recusou a operação.");
    }
    return lista.map((e) => {
      const erro: ErroMotor = {
        tipo: "NEGOCIO",
        codigo: e.code ?? "HTTP_422",
        mensagem: texto(e.detail ?? e.title) ?? "O motor recusou a operação.",
      };
      const campo = ponteiroParaCampo(e.pointer);
      if (campo !== undefined) erro.campo = campo;
      return erro;
    });
  }

  function mensagemDoProblema(json: unknown, xml: boolean): string {
    const p = schemas.problema.safeParse(json);
    const bruto = p.success ? (p.data.detail ?? p.data.title) : undefined;
    if (bruto === undefined) return "O motor recusou a entrada.";
    return xml ? mensagemDeXml(bruto) : mensagemGeral(bruto);
  }

  async function versao(motor: NomeMotor, forcar = false): Promise<Resposta<VersaoMotor>> {
    if (forcar) return lerVersaoDoMotor(motor); // leitura nova: não aproveita cache nem leitura em voo
    const emCache = cacheVersao.get(motor);
    if (emCache && deps.agora() < emCache.expira) {
      return { ok: true, dados: emCache.versao, versao: emCache.versao, duracaoMs: 0 };
    }
    const andamento = leituraEmVoo.get(motor);
    if (andamento) return andamento;
    const leitura = lerVersaoDoMotor(motor).finally(() => leituraEmVoo.delete(motor));
    leituraEmVoo.set(motor, leitura);
    return leitura;
  }

  async function lerVersaoDoMotor(motor: NomeMotor): Promise<Resposta<VersaoMotor>> {
    const rota =
      motor === "regime-regular" ? `${PREFIXO_REGIME}/dados-abertos/versao` : "/api/versao";
    const r = await transporte.chamar({ motor, metodo: "GET", rota });
    if (r.falha) {
      if (r.conexao) cacheVersao.delete(motor);
      return falha(r.falha);
    }
    if (r.status !== 200) {
      return falha(contrato(`versão: HTTP ${r.status}`));
    }
    const corpo = lerCorpo(r.texto);
    if (!corpo.ok) return falha(corpo.erro);
    const dados = validar(schemas.versaoDoMotor, corpo.dados);
    if (!dados.ok) return falha(dados.erro);
    const v: VersaoMotor = {
      motor,
      versaoApp: dados.dados.versaoApp,
      versaoDb: dados.dados.versaoDb,
      dataVersaoDb: dados.dados.dataVersaoDb,
    };
    const lidoEm = deps.agora();
    cacheVersao.set(motor, { versao: v, lidoEm, expira: lidoEm + CACHE_VERSAO_MS });
    return { ok: true, dados: v, versao: v, duracaoMs: r.duracaoMs };
  }

  // Chamada completa: versão, HTTP, mapeamento de status e leitura do corpo com schema.
  async function chamar<T>(
    pedido: Pedido,
    interpretar: (json: unknown) => Interpretacao<T>,
    opcoes: OpcoesChamada & { aceita422?: (json: unknown) => Interpretacao<T> } = {},
  ): Promise<Resposta<T>> {
    const emCache = cacheVersao.get(pedido.motor);
    const agora = deps.agora();
    const cacheVelho =
      emCache !== undefined && agora < emCache.expira && agora - emCache.lidoEm > CACHE_RECENTE_MS;
    const v = await versao(pedido.motor);
    if (!v.ok) return falha(v.erro, v.erros);
    const primeira = await executar(pedido, v.dados, interpretar, opcoes);
    if (!cacheVelho || !primeira.respondeu) return primeira.resposta;
    const atual = await versao(pedido.motor, true);
    if (!atual.ok) return falha(atual.erro, atual.erros, v.dados);
    if (mesmaVersao(atual.dados, v.dados)) return primeira.resposta;
    return (await executar(pedido, atual.dados, interpretar, opcoes)).resposta;
  }

  function mesmaVersao(a: VersaoMotor, b: VersaoMotor): boolean {
    return (
      a.versaoApp === b.versaoApp && a.versaoDb === b.versaoDb && a.dataVersaoDb === b.dataVersaoDb
    );
  }

  // Uma ida ao motor, com a versão já conhecida. `respondeu` diz se o motor chegou a responder.
  async function executar<T>(
    pedido: Pedido,
    versaoDoMotor: VersaoMotor,
    interpretar: (json: unknown) => Interpretacao<T>,
    opcoes: OpcoesChamada & { aceita422?: (json: unknown) => Interpretacao<T> },
  ): Promise<{ resposta: Resposta<T>; respondeu: boolean }> {
    const r: ResultadoHttp = await transporte.chamar(pedido);
    if (r.falha) {
      if (r.conexao) cacheVersao.delete(pedido.motor);
      return { resposta: falha(r.falha, undefined, versaoDoMotor), respondeu: false };
    }
    return {
      resposta: interpretarResposta(r, versaoDoMotor, interpretar, opcoes),
      respondeu: true,
    };
  }

  function interpretarResposta<T>(
    r: Extract<ResultadoHttp, { status: number }>,
    versaoDoMotor: VersaoMotor,
    interpretar: (json: unknown) => Interpretacao<T>,
    opcoes: OpcoesChamada & { aceita422?: (json: unknown) => Interpretacao<T> },
  ): Resposta<T> {
    const xml = opcoes.xml === true;
    const concluir = (i: Interpretacao<T>): Resposta<T> =>
      i.ok
        ? { ok: true, dados: i.dados, versao: versaoDoMotor, duracaoMs: r.duracaoMs }
        : falha(i.erro, i.erros, versaoDoMotor);

    if (r.status >= 200 && r.status < 300) {
      const corpo = lerCorpo(r.texto);
      if (!corpo.ok) return concluir(corpo);
      try {
        return concluir(interpretar(corpo.dados));
      } catch (e) {
        if (e instanceof ErroContrato) return concluir(recusa(contrato(e.detalhe)));
        throw e;
      }
    }
    const corpo = lerCorpo(r.texto);
    const json = corpo.ok ? corpo.dados : undefined;
    if (r.status === 400) {
      return concluir(entradaInvalida("MOTOR_400", mensagemDoProblema(json, xml)));
    }
    if (r.status === 404 && opcoes.consulta === true) {
      return concluir(
        recusa({
          tipo: "NEGOCIO",
          codigo: "NAO_ENCONTRADO",
          mensagem: mensagemDoProblema(json, xml),
        }),
      );
    }
    if (r.status === 422) {
      if (opcoes.aceita422) return concluir(opcoes.aceita422(json));
      return concluir(recusaVarios(erros422(json, xml)));
    }
    return concluir(recusa(contrato(`HTTP ${r.status} inesperado`)));
  }

  async function protegido<T>(tarefa: () => Promise<Resposta<T>>): Promise<Resposta<T>> {
    try {
      return await tarefa();
    } catch (e) {
      // Falha inesperada do próprio adaptador: nunca vaza mensagem, que poderia ter dado do corpo.
      const nome = e instanceof Error ? e.name : "Erro";
      return falha({
        tipo: "CONTRATO",
        codigo: "ERRO_NO_ADAPTADOR",
        mensagem: `Falha inesperada (${nome}).`,
      });
    }
  }

  function serializar(entrada: unknown, modo: "numero" | "texto"): Interpretacao<string> {
    try {
      return { ok: true, dados: serializarEntrada(entrada, modo) };
    } catch (e) {
      if (e instanceof ErroEntrada) return entradaInvalida(e.codigo, e.message);
      throw e;
    }
  }

  function recusarItens(itens: unknown[]): Falha | undefined {
    return itens.length > LIMITE_ITENS
      ? entradaInvalida(
          "ITENS_ACIMA_DO_LIMITE",
          `A operação tem ${itens.length} itens; o máximo é ${LIMITE_ITENS}.`,
        )
      : undefined;
  }

  function falhaSemChamada<T>(r: Falha): Resposta<T> {
    return falha(r.erro, r.erros);
  }

  function listaDeErros(lista: { codigo: string; mensagem: string }[]): Falha {
    return recusaVarios(
      lista.map((e) => ({
        tipo: "NEGOCIO" as const,
        codigo: e.codigo,
        mensagem: mensagemGeral(e.mensagem),
      })),
    );
  }

  function consulta(rota: string, parametros: Record<string, string>): string {
    const q = new URLSearchParams(parametros).toString();
    return `${PREFIXO_REGIME}${rota}?${q}`;
  }

  const motor: MotorCalculo = {
    versao: (nome) => protegido(() => versao(nome)),

    async aquecer() {
      await Promise.all([versao("regime-regular"), versao("simples-nacional")]);
      await Promise.all([
        motor.calcularRegimeGeral({
          id: "aquecer",
          versao: "1.0.0",
          dhFatoGerador: "2026-11-10T10:00:00-03:00",
          municipio: 3550308,
          uf: "SP",
          tpDoc: 55,
          itens: [
            {
              numero: 1,
              ncm: "84713012",
              cst: "000",
              cClassTrib: "000001",
              baseCalculo: "100.00",
              quantidade: "1",
              unidade: "UN",
            },
          ],
        }),
        motor.calcularSimples({
          id: "aquecer",
          versao: "1.0.0",
          data: "2027-03-15",
          tpDoc: "55",
          CRT: "1",
          itens: [
            {
              numero: 1,
              cAtivSN: "01",
              cClassTrib: "000001",
              ncm: "22030000",
              baseCalculo: "100.00",
              valorImpostoSeletivo: "0.00",
              pIBSSN: "1.25",
              pCBSSN: "2.75",
            },
          ],
        }),
      ]);
    },

    calcularRegimeGeral: (op: OperacaoRegimeGeral) =>
      protegido<Calculo>(async () => {
        const grande = recusarItens(op.itens);
        if (grande) return falhaSemChamada(grande);
        const corpo = serializar(op, "numero");
        if (!corpo.ok) return falhaSemChamada(corpo);
        return chamar(
          {
            motor: "regime-regular",
            metodo: "POST",
            rota: `${PREFIXO_REGIME}/observabilidade/regime-geral`,
            corpo: corpo.dados,
          },
          (json) => {
            const v = validar(schemas.respostaRegime, json);
            return v.ok ? { ok: true, dados: mapearRegime(v.dados, json) } : v;
          },
        );
      }),

    calcularSimples: (op: OperacaoSimples) =>
      protegido<Calculo>(async () => {
        const grande = recusarItens(op.itens);
        if (grande) return falhaSemChamada(grande);
        const corpo = serializar(op, "texto");
        if (!corpo.ok) return falhaSemChamada(corpo);
        return chamar(
          {
            motor: "simples-nacional",
            metodo: "POST",
            rota: `${PREFIXO_REGIME}/observabilidade/simples-nacional`,
            corpo: corpo.dados,
          },
          (json) => {
            const v = validar(schemas.respostaSimples, json);
            return v.ok ? { ok: true, dados: mapearSimples(v.dados, json) } : v;
          },
        );
      }),

    baseNfe: (e: EntradaBaseNfe) =>
      protegido(async () => {
        const corpo = serializar(e, "numero");
        if (!corpo.ok) return falhaSemChamada(corpo);
        return chamar(
          {
            motor: "regime-regular",
            metodo: "POST",
            rota: `${PREFIXO_REGIME}/base-calculo/base-calculo-unificada`,
            corpo: corpo.dados,
          },
          (json): Interpretacao<{ base: Decimal; bruto: unknown }> => {
            const v = validar(schemas.baseNfe, json);
            if (!v.ok) return v;
            if (v.dados.baseRG === null) return recusa(contrato("baseRG: nula na resposta"));
            return { ok: true, dados: { base: v.dados.baseRG, bruto: json } };
          },
        );
      }),

    baseNfse: (e: EntradaBaseNfse) =>
      protegido(async () => {
        const corpo = serializar(e, "numero");
        if (!corpo.ok) return falhaSemChamada(corpo);
        return chamar(
          {
            motor: "regime-regular",
            metodo: "POST",
            rota: `${PREFIXO_REGIME}/base-calculo/base-calculo-unificada-nfse`,
            corpo: corpo.dados,
          },
          (json) => {
            const v = validar(schemas.baseNfse, json);
            if (!v.ok) return v;
            if (v.dados.erros.length > 0) return listaDeErros(v.dados.erros);
            return {
              ok: true,
              dados: {
                baseRegimeGeral: v.dados.baseRG,
                baseSimples: v.dados.baseSN,
                avisos: v.dados.avisos,
                bruto: json,
              },
            };
          },
        );
      }),

    validarXml: (xml, tipo, subtipo) =>
      protegido(async () => {
        if (Buffer.byteLength(xml, "utf8") > LIMITE_XML_BYTES) {
          return falhaSemChamada(
            entradaInvalida(
              "XML_ACIMA_DO_LIMITE",
              "O XML passa de 5 MB e não foi enviado ao motor.",
            ),
          );
        }
        const invalido = (mensagem: string): { valido: boolean; erros: ErroMotor[] } => ({
          valido: false,
          erros: [{ tipo: "NEGOCIO", codigo: "XML_INVALIDO", mensagem }],
        });
        return chamar(
          {
            motor: "regime-regular",
            metodo: "POST",
            rota: consulta("/xml/validate", { tipo, subtipo }),
            corpo: xml,
            tipoConteudo: "application/xml",
          },
          (json) => {
            const v = validar(schemas.validacaoXml, json);
            if (!v.ok) return v;
            return {
              ok: true,
              dados: v.dados ? { valido: true, erros: [] } : invalido("O motor recusou o XML."),
            };
          },
          {
            xml: true,
            aceita422: (json) => {
              const e = erros422(json, true);
              return { ok: true, dados: invalido((e[0] as ErroMotor).mensagem) };
            },
          },
        );
      }),

    validarIndicadorNfse: (e) =>
      protegido(async () => {
        const corpo = JSON.stringify({
          ...(e.cTribNac !== undefined ? { cTribNac: e.cTribNac } : {}),
          cIndOp: e.cIndOp,
          cClassTrib: e.cClassTrib,
          nbs: e.nbs,
          dataOcorrenciaFatoGerador: e.data,
        });
        return chamar(
          {
            motor: "regime-regular",
            metodo: "POST",
            rota: `${PREFIXO_REGIME}/nfse/indicador-operacao/validate`,
            corpo,
          },
          (json) => {
            const v = validar(schemas.validacaoIndicador, json);
            return v.ok ? { ok: true, dados: { valido: v.dados.valido } } : v;
          },
        );
      }),

    localDaOperacaoNfse: (cIndOp, data) =>
      protegido(() =>
        chamar(
          {
            motor: "regime-regular",
            metodo: "GET",
            rota: consulta("/nfse/local-operacao", { cIndOp, dataOcorrenciaFatoGerador: data }),
          },
          (json) => {
            const v = validar(schemas.localOperacao, json);
            return v.ok
              ? {
                  ok: true,
                  dados: {
                    codigoLocalIncidencia: String(v.dados.codigoLocalIncidencia),
                    localIncidencia: v.dados.localIncidencia,
                  },
                }
              : v;
          },
          { consulta: true },
        ),
      ),

    indicadoresNfse: (nbs, data) =>
      protegido(() =>
        chamar(
          {
            motor: "regime-regular",
            metodo: "GET",
            rota: consulta("/nfse/indicador-operacao", { nbs, dataOcorrenciaFatoGerador: data }),
          },
          (json) => {
            const v = validar(schemas.listaIndicadores, json);
            return v.ok
              ? {
                  ok: true,
                  dados: v.dados.map((i) => ({
                    cIndOp: i.cIndOp,
                    descricao: `${i.tipoOperacao} (${i.localIncidencia})`,
                  })),
                }
              : v;
          },
          { consulta: true },
        ),
      ),

    classificacoesNfse: (nbs, data) =>
      protegido(() =>
        chamar(
          {
            motor: "regime-regular",
            metodo: "GET",
            rota: consulta("/nfse/situacoes-classificacoes-tributarias", { nbs, data }),
          },
          (json) => {
            const v = validar(schemas.listaClassificacoes, json);
            return v.ok
              ? {
                  ok: true,
                  dados: v.dados.map((c) => ({
                    cst: c.codigoSituacaoTributaria,
                    cClassTrib: c.codigoClassificacaoTributaria,
                    descricao: c.descricaoClassificacaoTributaria,
                  })),
                }
              : v;
          },
          { consulta: true },
        ),
      ),
  };

  return motor;
}
