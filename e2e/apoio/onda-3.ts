import { randomInt, randomUUID } from "node:crypto";
import { expect, request, type APIRequestContext, type Browser } from "@playwright/test";
import {
  lerAmostra,
  renumerarNfe,
  renumerarNfse,
} from "../../packages/dominio/src/nota/amostras/ler-amostra.ts";
import { dados, criarContaConfirmada, entrarPelaApi, pedirEscrita, prepararDono } from "./api.ts";
import { SENHA_FORTE, emailUnico, gerarCnpj } from "./dados.ts";
import { esperarEmail, linkDoEmail } from "./mailpit.ts";
import { montarZip } from "./notas.ts";
import { novoContexto } from "./teste.ts";

/** CNPJ do emitente das amostras sintéticas; cada teste troca por um CNPJ seu. */
const EMITENTE_DA_AMOSTRA = "11111111000111";

export type Amostra =
  | "nota-18300-correta.xml"
  | "nota-18301-cbs-errada.xml"
  | "nota-18305-total-nao-fecha.xml"
  | "nota-18307-um-centavo.xml";

/** Troca o ambiente de homologação por produção: a 004 só analisa produção. */
function emProducao(xml: string): string {
  return xml.replace(/<tpAmb>2<\/tpAmb>/, "<tpAmb>1</tpAmb>");
}

/** NF-e sintética de produção, do emitente pedido, com o número pedido (o número também entra na chave). */
export function nfeDeProducao(cnpj: string, numero: number, amostra: Amostra): string {
  const xml = renumerarNfe(lerAmostra("sinteticas", amostra), numero);
  return emProducao(xml.replaceAll(EMITENTE_DA_AMOSTRA, cnpj));
}

/** NFS-e sintética correta, de produção, do prestador pedido. */
export function nfseDeProducao(cnpj: string, numero = randomInt(1e5, 9e7)): string {
  const xml = renumerarNfse(lerAmostra("sinteticas", "nota-500-nfse-correta.xml"), numero);
  return emProducao(xml.replaceAll(EMITENTE_DA_AMOSTRA, cnpj));
}

/**
 * A nota da rejeição 1091: dois itens de R$ 2.315,79 e R$ 690,52, cada um com a CBS certa
 * (20,84 e 6,21), e o total de CBS declarado em 27,06 em vez de 27,05.
 */
export function nfeDaRejeicao1091(cnpj: string, numero: number): string {
  let xml = nfeDeProducao(cnpj, numero, "nota-18305-total-nao-fecha.xml");
  const [cabeca, item1, item2, cauda] = (() => {
    const i1 = xml.indexOf('<det nItem="1">');
    const i2 = xml.indexOf('<det nItem="2">');
    const fim = xml.indexOf("<total>");
    return [xml.slice(0, i1), xml.slice(i1, i2), xml.slice(i2, fim), xml.slice(fim)];
  })();
  const grupo = (bc: string, ibs: string, cbs: string) => `<IBSCBS>
                <CST>000</CST>
                <cClassTrib>000001</cClassTrib>
                <gIBSCBS>
                    <vBC>${bc}</vBC>
                    <gIBSUF><pIBSUF>0.10</pIBSUF><vIBSUF>${ibs}</vIBSUF></gIBSUF>
                    <gIBSMun><pIBSMun>0.00</pIBSMun><vIBSMun>0.00</vIBSMun></gIBSMun>
                    <vIBS>${ibs}</vIBS>
                    <gCBS><pCBS>0.90</pCBS><vCBS>${cbs}</vCBS></gCBS>
                </gIBSCBS>
            </IBSCBS>`;
  const novoItem = (item: string, valor: string, ibs: string, cbs: string) =>
    item
      .replace(/<vUnCom>[^<]*<\/vUnCom>/, `<vUnCom>${valor}</vUnCom>`)
      .replace(/<vUnTrib>[^<]*<\/vUnTrib>/, `<vUnTrib>${valor}</vUnTrib>`)
      .replace(/<qCom>[^<]*<\/qCom>/, "<qCom>1.0000</qCom>")
      .replace(/<qTrib>[^<]*<\/qTrib>/, "<qTrib>1.0000</qTrib>")
      .replace(/<vProd>[^<]*<\/vProd>/, `<vProd>${valor}</vProd>`)
      .replace(/<IBSCBS>[\s\S]*<\/IBSCBS>/, grupo(valor, ibs, cbs));
  xml =
    cabeca +
    novoItem(item1, "2315.79", "2.32", "20.84") +
    novoItem(item2, "690.52", "0.69", "6.21") +
    cauda;
  return xml
    .replace(/<vProd>1250\.00<\/vProd>/, "<vProd>3006.31</vProd>")
    .replace(/<vNF>1250\.00<\/vNF>/, "<vNF>3006.31</vNF>")
    .replace(/<vBCIBSCBS>[^<]*<\/vBCIBSCBS>/, "<vBCIBSCBS>3006.31</vBCIBSCBS>")
    .replace(/(<vIBSUF>)1\.00(<\/vIBSUF>\s*<\/gIBSUF>\s*<gIBSMun>)/, "$13.01$2")
    .replace(/(<vIBS>)1\.00(<\/vIBS>\s*<vCredPres>)/, "$13.01$2")
    .replace(/(<vCBS>)14\.00(<\/vCBS>\s*<vCredPres>)/, "$127.06$2");
}

/** Corpo multipart que a URL assinada do Storage espera: o mesmo do cliente oficial do Supabase. */
function multipart(nome: string, tipo: string, conteudo: Buffer) {
  const limite = `----e2e${randomUUID().replaceAll("-", "")}`;
  const corpo = Buffer.concat([
    Buffer.from(
      `--${limite}\r\nContent-Disposition: form-data; name="cacheControl"\r\n\r\n3600\r\n--${limite}\r\nContent-Disposition: form-data; name=""; filename="${nome}"\r\nContent-Type: ${tipo}\r\n\r\n`,
    ),
    conteudo,
    Buffer.from(`\r\n--${limite}--\r\n`),
  ]);
  return { corpo, tipoDoCorpo: `multipart/form-data; boundary=${limite}` };
}

export type Arquivo = { nome: string; xml: string };

/** Importa um lote pela API: cria o lote, manda cada arquivo ao Storage e avisa que terminou. Devolve o id do lote. */
export async function importarLote(api: APIRequestContext, arquivos: Arquivo[]): Promise<string> {
  const zip = montarZip(arquivos.map((a) => ({ nome: a.nome, dados: Buffer.from(a.xml) })));
  const criado = await pedirEscrita(api, "POST", "/api/v1/lotes", {
    arquivos: [{ nome: "lote.zip", tipo: "application/zip", tamanho: zip.length }],
  });
  expect(criado.status(), await criado.text()).toBe(201);
  const { lote, envios } = await dados<{ lote: { id: string }; envios: { url: string }[] }>(criado);
  const armazenamento = await request.newContext();
  try {
    const { corpo, tipoDoCorpo } = multipart("lote.zip", "application/zip", zip);
    const enviado = await armazenamento.put(envios[0]!.url, {
      headers: { "content-type": tipoDoCorpo },
      data: corpo,
    });
    expect(enviado.status(), "enviar ao Storage").toBeLessThan(300);
  } finally {
    await armazenamento.dispose();
  }
  const avisou = await pedirEscrita(api, "POST", `/api/v1/lotes/${lote.id}/enviado`);
  expect(avisou.status(), await avisou.text()).toBe(202);
  return lote.id;
}

export type NotaDaLista = {
  id: string;
  numero: string;
  resultado: string;
  pendenciasAbertas: number;
};

/** Espera o lote concluir e o worker analisar todas as notas esperadas do cliente. */
export async function esperarAnalise(
  api: APIRequestContext,
  loteId: string,
  clienteId: string,
  quantas: number,
): Promise<NotaDaLista[]> {
  await expect
    .poll(
      async () =>
        (await dados<{ situacao: string }>(await api.get(`/api/v1/lotes/${loteId}`))).situacao,
      {
        timeout: 60_000,
        message: "lote concluído",
      },
    )
    .toBe("concluido");
  let notas: NotaDaLista[] = [];
  await expect
    .poll(
      async () => {
        const r = await api.get("/api/v1/notas", { params: { clienteId, porPagina: "100" } });
        notas = ((await r.json()) as { dados: NotaDaLista[] }).dados;
        return notas.length === quantas && notas.every((n) => n.resultado !== "sem_analise");
      },
      { timeout: 90_000, message: "notas analisadas pelo worker" },
    )
    .toBe(true);
  return notas;
}

export type Papel = "analista" | "leitura";

/**
 * Convida uma pessoa para o escritório do `dono`, cria a conta dela, aceita o convite pela API e devolve
 * o contexto de navegador já com a sessão aberta. Quem chama fecha o contexto.
 */
export async function pessoaDoEscritorio(browser: Browser, dono: APIRequestContext, papel: Papel) {
  const email = emailUnico(`${papel}-e2e`);
  const convite = await pedirEscrita(dono, "POST", "/api/v1/convites", { email, papel });
  expect(convite.status(), await convite.text()).toBe(201);
  const mensagem = await esperarEmail(email, "Convite para entrar em");
  const token = new URL(linkDoEmail(mensagem, "/convite?token=")).searchParams.get("token")!;
  const contexto = await novoContexto(browser);
  await criarContaConfirmada(contexto.request, {
    nome: `Pessoa ${papel}`,
    email,
    senha: SENHA_FORTE,
  });
  await entrarPelaApi(contexto.request, email, SENHA_FORTE);
  const aceito = await pedirEscrita(contexto.request, "POST", "/api/v1/convites/aceitar", {
    token,
  });
  expect(aceito.status(), await aceito.text()).toBe(200);
  return contexto;
}

export type Causa = {
  id: string;
  codigo: string;
  situacao: string;
  notasAbertas: number;
  notasTotal: number;
  clienteNome: string;
};

export async function listarCausas(api: APIRequestContext, situacao = "aberta"): Promise<Causa[]> {
  const r = await api.get("/api/v1/causas", { params: { situacao } });
  expect(r.status()).toBe(200);
  return ((await r.json()) as { dados: Causa[] }).dados;
}

export type ClienteCriado = { id: string; cnpj: string; razaoSocial: string };

/** Escritório novo (dono já logado em `api`) com um cliente de CNPJ fictício. */
export async function escritorioComCliente(api: APIRequestContext, rotulo: string) {
  await prepararDono(api, {
    email: emailUnico(`dono-${rotulo}`),
    cnpj: gerarCnpj(),
    nome: `Escritório ${rotulo} E2E`,
  });
  const cnpj = gerarCnpj();
  const resposta = await pedirEscrita(api, "POST", "/api/v1/clientes", {
    cnpj,
    razaoSocial: `Empresa Teste ${rotulo} Ltda`,
    origem: "manual",
  });
  expect(resposta.status(), await resposta.text()).toBe(201);
  return { cliente: await dados<ClienteCriado>(resposta), cnpj };
}

/** Dados fictícios da sonda de LGPD: nenhum deles pode aparecer em PDF, tabela ou log. */
export const SONDA = {
  cpf: "52998224725",
  cpfMascarado: "529.982.247-25",
  nome: "MARIA SONDA FICTICIA",
  descricao: "PRODUTO SONDA LGPD ZETA",
  razaoSocialDeMei: "JOSE SONDA FICTICIO",
} as const;

/** A NF-e com o destinatário trocado por uma pessoa física (CPF e nome da sonda) e a descrição dos itens da sonda. */
export function comSonda(xml: string): string {
  return xml
    .replace(
      /(<dest>\s*)<CNPJ>\d{14}<\/CNPJ>(\s*)<xNome>[^<]*<\/xNome>/,
      `$1<CPF>${SONDA.cpf}</CPF>$2<xNome>${SONDA.nome}</xNome>`,
    )
    .replace(/<indIEDest>1<\/indIEDest>\s*<IE>\d+<\/IE>/, "<indIEDest>9</indIEDest>")
    .replace(/<xProd>[^<]*<\/xProd>/g, `<xProd>${SONDA.descricao}</xProd>`);
}

/** Espera o relatório sair de `na_fila` e `gerando`. */
export async function esperarRelatorio(api: APIRequestContext, id: string, situacao = "pronto") {
  await expect
    .poll(
      async () =>
        (await dados<{ situacao: string }>(await api.get(`/api/v1/relatorios/${id}`))).situacao,
      { timeout: 90_000, message: `relatório ${situacao}` },
    )
    .toBe(situacao);
}
