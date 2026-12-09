import { describe, expect, it } from "vitest";
import { ErroTemporario } from "../fila.ts";
import { processarLote } from "./lote.ts";
import type { LoteParaLer } from "./portas.ts";
import {
  criarArmazenamentoFalso,
  criarRepositorioFalso,
  ESCRITORIO,
  type RepositorioFalso,
} from "./testes/falsas.ts";
import {
  assinar,
  chaveDaNfe,
  cnpjDe,
  eventoDeCancelamento,
  nfe,
  semAssinatura,
} from "./testes/notas.ts";
import { montarZip } from "./testes/zip-falso.ts";

const LOTE = "aaaaaaaa-0000-4000-8000-000000000001";
const LINK = "bbbbbbbb-0000-4000-8000-000000000001";
const REQ = "req-de-teste";
const texto = (s: string) => Buffer.from(s);

type Arquivo = [nome: string, dados: Buffer | string];

type Cenario = {
  origem?: LoteParaLer["origem"];
  liberado?: boolean;
  carteira?: string[];
  arquivos: Arquivo[];
  clienteDoLink?: string;
  prazoEmMs?: number;
  relogio?: () => Date;
  prazoDasAssinaturasEmMs?: number;
};

async function rodar(c: Cenario) {
  const entradas = (c.carteira ?? []).map(
    (cnpj, i) =>
      [cnpj, `cccccccc-0000-4000-8000-${String(i + 1).padStart(12, "0")}`] as [string, string],
  );
  const idDoLink = c.clienteDoLink
    ? entradas.find(([cnpj]) => cnpj === c.clienteDoLink)?.[1]
    : undefined;
  const repo = criarRepositorioFalso(
    [
      {
        id: LOTE,
        escritorioId: ESCRITORIO,
        origem: c.origem ?? "upload",
        situacao: "na_fila",
        linkEnvioId: c.origem === "link" ? LINK : null,
        liberado: c.liberado ?? false,
      },
    ],
    entradas,
    idDoLink ? { link: [LINK, idDoLink] } : {},
  );
  const armazenamento = criarArmazenamentoFalso();
  c.arquivos.forEach(([nome, dados], i) => {
    armazenamento.arquivos.set(
      `entrada|${ESCRITORIO}/${LOTE}/${String(i + 1).padStart(4, "0")}-${nome}`,
      typeof dados === "string" ? texto(dados) : dados,
    );
  });
  const logs: string[] = [];
  const log = (evento: string, campos: Record<string, unknown> = {}) =>
    void logs.push(JSON.stringify({ evento, ...campos }));
  await processarLote(
    {
      repo,
      armazenamento,
      log,
      agora: c.relogio ?? (() => new Date()),
      ...(c.prazoEmMs ? { prazoEmMs: c.prazoEmMs } : {}),
      ...(c.prazoDasAssinaturasEmMs !== undefined
        ? { prazoDasAssinaturasEmMs: c.prazoDasAssinaturasEmMs }
        : {}),
    },
    { loteId: LOTE, idRequisicao: REQ },
  );
  return { repo, armazenamento, logs, lote: repo.lotes.get(LOTE)! };
}

const motivos = (repo: RepositorioFalso) => repo.quarentena.map((q) => q.motivo);

describe("lote misturado (upload)", () => {
  const clientes = Array.from({ length: 10 }, (_, i) => cnpjDe(30000001 + i));
  const novo = cnpjDe(30000099);
  const notas = clientes.map((cnpj, i) => nfe(cnpj, i + 1));

  it("10 clientes, 3 duplicadas, 1 PDF e 1 CNPJ novo geram o resumo certo", async () => {
    const zip = montarZip([
      ...notas.map((xml, i) => ({ nome: `n${i}.xml`, dados: texto(xml) })),
      ...[0, 1, 2].map((i) => ({ nome: `copia${i}.xml`, dados: texto(notas[i]!) })),
      { nome: "relatorio.pdf", dados: texto("%PDF-1.4 sintetico") },
      { nome: "novo.xml", dados: texto(nfe(novo, 500)) },
    ]);
    const { repo, armazenamento, lote } = await rodar({
      carteira: clientes,
      arquivos: [["notas.zip", zip]],
    });

    expect(lote.situacao).toBe("concluido");
    expect(lote.resumo).toEqual({
      recebidos: 15,
      lidas: 11,
      duplicadas: 3,
      quarentena: 1,
      clientesNovos: 1,
      recebidas: 0,
    });
    expect(motivos(repo)).toEqual(["nao_e_nota"]);
    expect(repo.notas.size).toBe(11);
    expect(repo.analises).toHaveLength(11);
    expect(repo.analises.every((a) => a.idRequisicao === REQ)).toBe(true);
    expect(repo.clientesNovos.map((c) => c.cnpj)).toEqual([novo]);
    // o XML de cada nota vai para o bucket xml e o envio original sai do bucket entrada
    expect(armazenamento.chaves("xml")).toHaveLength(11);
    expect(armazenamento.chaves("entrada").filter((c) => c.includes(`/${LOTE}/`))).toEqual([]);
  });

  it("XMLs soltos, sem ZIP, também entram", async () => {
    const { lote } = await rodar({
      carteira: [cnpjDe(30000001)],
      arquivos: [
        ["a.xml", nfe(cnpjDe(30000001), 1)],
        ["b.xml", nfe(cnpjDe(30000001), 2)],
      ],
    });
    expect(lote.resumo).toMatchObject({ recebidos: 2, lidas: 2 });
  });

  it("a assinatura do upload só é registrada, nunca bloqueia, e vem depois do resumo", async () => {
    const emitente = cnpjDe(30000001);
    const valida = nfe(emitente, 1, { assinada: true });
    const { repo, lote } = await rodar({
      carteira: [emitente],
      arquivos: [
        ["valida.xml", valida],
        ["falsa.xml", nfe(emitente, 2)],
        ["sem.xml", semAssinatura(nfe(emitente, 3))],
      ],
    });
    expect(lote.resumo.lidas).toBe(3);
    expect(repo.quarentena).toHaveLength(0);
    const porChave = (xml: string) =>
      repo.assinaturas.get(repo.notas.get(`${ESCRITORIO}:${chaveDaNfe(xml)}`)!.id);
    expect(porChave(valida)).toBe("valida");
    expect(porChave(nfe(emitente, 2))).toBe("invalida");
    // sem elemento Signature não há o que conferir: fica ausente de saída
    const semNota = repo.notas.get(`${ESCRITORIO}:${chaveDaNfe(nfe(emitente, 3))}`)!;
    expect(semNota.assinatura).toBe("ausente");
    expect(repo.assinaturas.has(semNota.id)).toBe(false);
  });

  it("emissão anterior a 2026 vira fora da reforma e não vai para a análise", async () => {
    const emitente = cnpjDe(30000001);
    const { repo, lote } = await rodar({
      carteira: [emitente],
      arquivos: [["velha.xml", nfe(emitente, 1, { emissao: "2025-11-10T10:00:00-03:00" })]],
    });
    expect(lote.resumo.lidas).toBe(1);
    expect([...repo.notas.values()][0]!.situacao).toBe("fora_da_reforma");
    expect(repo.analises).toHaveLength(0);
  });

  it("CNPJ da carteira só como destinatário conta em recebidas, sem análise e sem cliente novo", async () => {
    const dono = cnpjDe(30000001);
    const { repo, lote } = await rodar({
      carteira: [dono],
      arquivos: [["recebida.xml", nfe(cnpjDe(30000050), 1, { destinatario: dono })]],
    });
    expect(lote.resumo).toMatchObject({ recebidas: 1, lidas: 0, clientesNovos: 0 });
    expect([...repo.notas.values()][0]!.situacao).toBe("recebida");
    expect([...repo.notas.values()][0]!.clienteId).toBe(repo.clientes.get(dono));
    expect(repo.analises).toHaveLength(0);
  });

  it("ZIP dentro de ZIP (um nível) é aberto", async () => {
    const emitente = cnpjDe(30000001);
    const interno = montarZip([{ nome: "n.xml", dados: texto(nfe(emitente, 1)) }]);
    const externo = montarZip([
      { nome: "interno.zip", dados: interno, comprimir: false },
      { nome: "outra.xml", dados: texto(nfe(emitente, 2)) },
    ]);
    const { lote } = await rodar({ carteira: [emitente], arquivos: [["x.zip", externo]] });
    expect(lote.resumo).toMatchObject({ recebidos: 2, lidas: 2 });
  });

  it("XML de 6 MB vai para a quarentena como arquivo grande, solto ou dentro do ZIP", async () => {
    const grande = Buffer.alloc(6 * 1024 * 1024, "a");
    const solto = await rodar({ arquivos: [["grande.xml", grande]] });
    expect(motivos(solto.repo)).toEqual(["arquivo_grande"]);
    expect(solto.lote.situacao).toBe("concluido");
    const noZip = await rodar({
      arquivos: [["z.zip", montarZip([{ nome: "grande.xml", dados: grande, comprimir: false }])]],
    });
    expect(motivos(noZip.repo)).toEqual(["arquivo_grande"]);
  });

  it("XML com DTD e arquivo que não é nota vão para a quarentena sem derrubar o lote", async () => {
    const emitente = cnpjDe(30000001);
    const { repo, lote } = await rodar({
      carteira: [emitente],
      arquivos: [
        ["dtd.xml", '<?xml version="1.0"?><!DOCTYPE a [<!ENTITY x "y">]><a>&x;</a>'],
        ["texto.xml", "isto não é xml"],
        ["ok.xml", nfe(emitente, 1)],
      ],
    });
    expect(lote.situacao).toBe("concluido");
    expect(lote.resumo).toMatchObject({ recebidos: 3, lidas: 1, quarentena: 2 });
    expect(repo.quarentena).toHaveLength(2);
  });
});

describe("cancelamento", () => {
  it("depois da nota, marca a nota como cancelada", async () => {
    const emitente = cnpjDe(30000001);
    const nota = nfe(emitente, 1);
    const { repo } = await rodar({
      carteira: [emitente],
      arquivos: [
        ["nota.xml", nota],
        ["evento.xml", eventoDeCancelamento(chaveDaNfe(nota))],
      ],
    });
    // os dois arquivos andam juntos; o resultado final não depende da ordem
    expect([...repo.notas.values()][0]!.situacaoFinal).toBe("cancelada");
  });

  it("antes da nota, a nota nasce cancelada", async () => {
    const emitente = cnpjDe(30000001);
    const nota = nfe(emitente, 1);
    const { repo } = await rodar({
      carteira: [emitente],
      arquivos: [
        ["0evento.xml", eventoDeCancelamento(chaveDaNfe(nota))],
        ["nota.xml", nota],
      ],
    });
    expect([...repo.notas.values()][0]!.situacaoFinal).toBe("cancelada");
    expect(repo.analises).toHaveLength(0);
  });

  it("por e-mail, cancelamento de CNPJ fora da carteira vai para a quarentena", async () => {
    const { repo } = await rodar({
      origem: "email",
      carteira: [cnpjDe(30000001)],
      arquivos: [["evento.xml", eventoDeCancelamento(chaveDaNfe(nfe(cnpjDe(30000077), 1)))]],
    });
    expect(motivos(repo)).toEqual(["cnpj_fora_da_carteira"]);
    expect(repo.cancelamentosPendentes.size).toBe(0);
  });
});

describe("e-mail", () => {
  const emitente = cnpjDe(30000001);

  it("emitente fora da carteira vai para a quarentena, sem cadastrar cliente", async () => {
    const { repo, lote } = await rodar({
      origem: "email",
      carteira: [emitente],
      arquivos: [["x.xml", assinar(nfe(cnpjDe(30000077), 1))]],
    });
    expect(motivos(repo)).toEqual(["cnpj_fora_da_carteira"]);
    expect(repo.clientesNovos).toHaveLength(0);
    expect(lote.resumo).toMatchObject({ lidas: 0, quarentena: 1 });
  });

  it("assinatura ausente e inválida vão para a quarentena; válida entra", async () => {
    const { repo, lote } = await rodar({
      origem: "email",
      carteira: [emitente],
      arquivos: [
        ["ausente.xml", semAssinatura(nfe(emitente, 1))],
        ["invalida.xml", nfe(emitente, 2)],
        ["valida.xml", assinar(nfe(emitente, 3))],
      ],
    });
    expect(motivos(repo).sort()).toEqual(["assinatura_ausente", "assinatura_invalida"]);
    expect(lote.resumo).toMatchObject({ lidas: 1, quarentena: 2 });
    expect([...repo.notas.values()][0]!.assinatura).toBe("valida");
  });

  it("arquivo liberado da quarentena não volta para ela: cadastra o cliente e aceita sem assinatura", async () => {
    const novo = cnpjDe(30000088);
    const { repo, lote } = await rodar({
      origem: "email",
      liberado: true,
      carteira: [emitente],
      arquivos: [["x.xml", semAssinatura(nfe(novo, 1))]],
    });
    expect(repo.quarentena).toHaveLength(0);
    expect(lote.resumo).toMatchObject({ lidas: 1, clientesNovos: 1 });
  });
});

describe("link", () => {
  const dono = cnpjDe(30000001);
  const outro = cnpjDe(30000002);

  it("só o emitente que é o cliente do link entra; outro CNPJ, mesmo da carteira, vai para a quarentena", async () => {
    const { repo, lote } = await rodar({
      origem: "link",
      carteira: [dono, outro],
      clienteDoLink: dono,
      arquivos: [
        ["meu.xml", assinar(nfe(dono, 1))],
        ["alheio.xml", assinar(nfe(outro, 2))],
      ],
    });
    expect(motivos(repo)).toEqual(["cnpj_de_outro_cliente"]);
    expect(lote.resumo).toMatchObject({ lidas: 1, quarentena: 1 });
    expect([...repo.notas.values()][0]!.clienteId).toBe(repo.clientes.get(dono));
  });

  it("assinatura ausente ou inválida por link vai para a quarentena", async () => {
    const { repo } = await rodar({
      origem: "link",
      carteira: [dono],
      clienteDoLink: dono,
      arquivos: [
        ["a.xml", semAssinatura(nfe(dono, 1))],
        ["b.xml", nfe(dono, 2)],
      ],
    });
    expect(motivos(repo).sort()).toEqual(["assinatura_ausente", "assinatura_invalida"]);
  });

  it("não cadastra cliente novo por link", async () => {
    const { repo } = await rodar({
      origem: "link",
      carteira: [dono],
      clienteDoLink: dono,
      arquivos: [["x.xml", assinar(nfe(cnpjDe(30000077), 1))]],
    });
    expect(repo.clientesNovos).toHaveLength(0);
    expect(motivos(repo)).toEqual(["cnpj_de_outro_cliente"]);
  });
});

describe("limites do ZIP: o lote falha com motivo e o worker segue", () => {
  const emitente = cnpjDe(30000001);

  async function falhaCom(zip: Buffer, motivo: string) {
    const { lote, repo, armazenamento } = await rodar({
      carteira: [emitente],
      arquivos: [["x.zip", zip]],
    });
    expect(lote.situacao).toBe("falhou");
    expect(lote.erro).toBe(motivo);
    expect(repo.notas.size).toBe(0);
    expect(armazenamento.chaves("entrada").filter((c) => c.includes(`/${LOTE}/`))).toEqual([]);
  }

  it("ZIP bomba (razão acima de 100:1)", async () => {
    await falhaCom(
      montarZip([{ nome: "bomba.xml", dados: Buffer.alloc(120 * 1024 * 1024, 0) }]),
      "zip_razao",
    );
  }, 60_000);

  it("ZIP com 5.001 entradas", async () => {
    const entradas = Array.from({ length: 5001 }, (_, i) => ({
      nome: `${i}.txt`,
      dados: texto("x"),
      comprimir: false,
    }));
    await falhaCom(montarZip(entradas), "zip_entradas");
  });

  it("ZIP dentro de ZIP dentro de ZIP", async () => {
    const z3 = montarZip([{ nome: "n.xml", dados: texto(nfe(emitente, 1)) }]);
    const z2 = montarZip([{ nome: "z3.zip", dados: z3, comprimir: false }]);
    const z1 = montarZip([{ nome: "z2.zip", dados: z2, comprimir: false }]);
    await falhaCom(montarZip([{ nome: "z1.zip", dados: z1, comprimir: false }]), "zip_aninhado");
  });

  it("arquivo que não é ZIP, mas tem o nome", async () => {
    await falhaCom(texto("isto não é um zip"), "zip_invalido");
  });

  it("depois de um lote que falha, o próximo lote do mesmo worker é lido normalmente", async () => {
    const entradas = Array.from({ length: 5001 }, (_, i) => ({
      nome: `${i}.txt`,
      dados: texto("x"),
      comprimir: false,
    }));
    const falho = await rodar({ arquivos: [["x.zip", montarZip(entradas)]] });
    expect(falho.lote.situacao).toBe("falhou");
    const bom = await rodar({ carteira: [emitente], arquivos: [["a.xml", nfe(emitente, 1)]] });
    expect(bom.lote.situacao).toBe("concluido");
  });
});

describe("tempo e erros do banco", () => {
  it("passou de 5 minutos, o lote falha por tempo", async () => {
    const emitente = cnpjDe(30000001);
    let agora = Date.parse("2026-11-25T12:00:00Z");
    const { lote } = await rodar({
      carteira: [emitente],
      arquivos: [
        ["a.xml", nfe(emitente, 1)],
        ["b.xml", nfe(emitente, 2)],
      ],
      relogio: () => new Date((agora += 200_000)),
    });
    expect(lote.situacao).toBe("falhou");
    expect(lote.erro).toBe("tempo_esgotado");
  });

  it("banco fora do ar não falha o lote: o erro passageiro volta para a fila", async () => {
    const emitente = cnpjDe(30000001);
    const repo = criarRepositorioFalso(
      [
        {
          id: LOTE,
          escritorioId: ESCRITORIO,
          origem: "upload",
          situacao: "na_fila",
          linkEnvioId: null,
          liberado: false,
        },
      ],
      [[emitente]],
    );
    repo.falhaTemporaria = new ErroTemporario("banco indisponível", 30);
    const armazenamento = criarArmazenamentoFalso();
    armazenamento.arquivos.set(`entrada|${ESCRITORIO}/${LOTE}/0001-a.xml`, texto(nfe(emitente, 1)));
    await expect(
      processarLote(
        { repo, armazenamento, log: () => {}, agora: () => new Date() },
        { loteId: LOTE, idRequisicao: REQ },
      ),
    ).rejects.toBeInstanceOf(ErroTemporario);
    expect(repo.lotes.get(LOTE)!.situacao).toBe("lendo");
  });

  it("lote já concluído ou inexistente é ignorado", async () => {
    const repo = criarRepositorioFalso([
      {
        id: LOTE,
        escritorioId: ESCRITORIO,
        origem: "upload",
        situacao: "concluido",
        linkEnvioId: null,
        liberado: false,
      },
    ]);
    const armazenamento = criarArmazenamentoFalso();
    const deps = { repo, armazenamento, log: () => {}, agora: () => new Date() };
    await processarLote(deps, { loteId: LOTE, idRequisicao: REQ });
    await processarLote(deps, {
      loteId: "cccccccc-0000-4000-8000-000000000001",
      idRequisicao: REQ,
    });
    expect(repo.notas.size).toBe(0);
  });
});

describe("sonda de log", () => {
  it("nenhum CNPJ, CPF, chave, nome de arquivo nem conteúdo de XML chega ao log", async () => {
    const emitente = cnpjDe(30000001);
    const novo = cnpjDe(30000099);
    const nota = nfe(emitente, 1, { assinada: true });
    const { logs } = await rodar({
      carteira: [emitente],
      arquivos: [
        [
          "cliente-12345678901-fatura.zip",
          montarZip([
            { nome: "nota-de-Maria-da-Silva.xml", dados: texto(nota) },
            { nome: "novo.xml", dados: texto(nfe(novo, 2)) },
            { nome: "sigilo.pdf", dados: texto("%PDF") },
            { nome: "dtd.xml", dados: texto("<!DOCTYPE x [<!ENTITY y 'z'>]><x/>") },
          ]),
        ],
      ],
    });
    const tudo = logs.join("\n");
    expect(tudo.length).toBeGreaterThan(0);
    expect(tudo).not.toMatch(/\d{11,}/);
    for (const proibido of [
      emitente,
      novo,
      chaveDaNfe(nota),
      "12345678901",
      "Maria",
      "fatura",
      "<nNF",
      "EXEMPLO",
      ".xml",
      ".zip",
    ]) {
      expect(tudo).not.toContain(proibido);
    }
  });
});
