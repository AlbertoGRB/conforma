import { describe, expect, it } from "vitest";
import type { ClienteDoBanco } from "../base.ts";
import { criarRepositorioDaExportacao } from "./repositorio.ts";

const ESCRITORIO = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const NOTA = "00000000-0000-4000-8000-000000000001";
const CLIENTE = "c1000000-0000-4000-8000-00000000000a";
const ANALISE = "a1000000-0000-4000-8000-00000000000a";

type Chamada = { tabela: string; colunas: string; filtros: [string, string, unknown][] };

/** Cliente do banco de mentira: anota cada consulta e devolve linhas fixas por tabela. */
function bancoFalso(linhas: Record<string, unknown[]>) {
  const chamadas: Chamada[] = [];
  const banco = {
    from(tabela: string) {
      const chamada: Chamada = { tabela, colunas: "", filtros: [] };
      chamadas.push(chamada);
      const consulta: Record<string, unknown> = {
        select(colunas: string) {
          chamada.colunas = colunas;
          return consulta;
        },
        eq(coluna: string, valor: unknown) {
          chamada.filtros.push(["eq", coluna, valor]);
          return consulta;
        },
        in(coluna: string, valor: unknown) {
          chamada.filtros.push(["in", coluna, valor]);
          return consulta;
        },
        gt(coluna: string, valor: unknown) {
          chamada.filtros.push(["gt", coluna, valor]);
          return consulta;
        },
        order: () => consulta,
        limit: () => consulta,
        then: (resolver: (r: unknown) => unknown) =>
          resolver({ data: linhas[tabela] ?? [], error: null }),
      };
      return consulta;
    },
  } as unknown as ClienteDoBanco;
  return { banco, chamadas };
}

const PROIBIDAS = [
  "lida",
  "caminho_xml",
  "texto",
  "assunto",
  "email",
  "telefone",
  "destinatario",
  "dados",
  "declarado",
];

describe("leitura do banco para a exportação", () => {
  it("toda consulta filtra por escritório e nenhuma pede coluna de dado pessoal ou de conteúdo", async () => {
    const { banco, chamadas } = bancoFalso({
      cliente: [
        {
          id: CLIENTE,
          cnpj: "12345678000190",
          razao_social: "Padaria Fictícia",
          nome_fantasia: null,
          regime: "simples",
          uf: "SP",
          municipio_ibge: "3550308",
          situacao: "ativo",
          criado_em: "2026-01-01T00:00:00Z",
        },
      ],
      nota: [
        {
          id: NOTA,
          cliente_id: CLIENTE,
          chave: "3".repeat(44),
          modelo: "nfe",
          numero: "1",
          serie: "1",
          emitida_em: "2026-10-05T12:00:00Z",
          valor_total: 100.5,
          situacao: "lida",
          emitente_cnpj: "11222333000181",
        },
      ],
      analise_atual: [
        {
          nota_id: NOTA,
          analise_id: ANALISE,
          resultado: "com_pendencia",
          simulado: false,
          pendencias_abertas: 2,
        },
      ],
      analise: [{ id: ANALISE, versao_regras: "1.0.0", versao_motor_chave: "m1" }],
      pendencia: [
        {
          id: "p1000000-0000-4000-8000-00000000000a",
          cliente_id: CLIENTE,
          nota_id: NOTA,
          codigo: "base_diferente",
          severidade: "corrigir",
          item: 1,
          campo: "vBC",
          impacto_centavos: 1250,
          simulado: false,
          situacao: "aberta",
          detectada_em: "2026-11-01T12:00:00Z",
          baixada_em: null,
        },
      ],
      aviso: [
        {
          id: "a2000000-0000-4000-8000-00000000000a",
          cliente_id: CLIENTE,
          canal_pedido: "email",
          situacao: "enfileirado",
          criado_em: "2026-11-03T13:00:00Z",
          enfileirado_em: null,
        },
      ],
    });
    const r = criarRepositorioDaExportacao(banco);
    const clientes = await r.clientes(ESCRITORIO, null, 1000);
    const notas = await r.notas(ESCRITORIO, NOTA, 1000);
    const pendencias = await r.pendencias(ESCRITORIO, null, 1000);
    const avisos = await r.avisos(ESCRITORIO, null, 1000);
    await r.cnpjsDosClientes(ESCRITORIO, [CLIENTE]);

    expect(clientes).toHaveLength(1);
    expect(notas[0]).toMatchObject({
      valorTotal: "100.50",
      cnpjEmitente: "11222333000181",
      resultadoDaAnalise: "com_pendencia",
      pendenciasAbertas: 2,
      versaoDoMotor: "m1",
      versaoDaBase: "1.0.0",
    });
    expect(pendencias[0]).toMatchObject({ chaveDaNota: "3".repeat(44), impactoCentavos: 1250 });
    expect(avisos[0]).toMatchObject({ canal: "email" });

    expect(chamadas.map((c) => c.tabela).sort()).toEqual(
      [
        "analise",
        "analise_atual",
        "aviso",
        "cliente",
        "cliente",
        "nota",
        "nota",
        "pendencia",
      ].sort(),
    );
    for (const c of chamadas) {
      expect(c.filtros, c.tabela).toContainEqual(["eq", "escritorio_id", ESCRITORIO]);
      for (const proibida of PROIBIDAS) {
        const colunas = c.colunas.replaceAll(/emitente_cnpj:lida->emitente->>cnpj/g, "");
        expect(colunas, `${c.tabela}: ${proibida}`).not.toMatch(new RegExp(`\b${proibida}\b`));
      }
    }
    expect(
      chamadas.find((c) => c.tabela === "nota" && c.colunas.includes("emitente"))?.filtros,
    ).toContainEqual(["gt", "id", NOTA]);
  });

  it("nota sem análise sai sem resultado nem versões", async () => {
    const { banco } = bancoFalso({
      nota: [
        {
          id: NOTA,
          cliente_id: CLIENTE,
          chave: "3".repeat(44),
          modelo: "nfse",
          numero: "1",
          serie: null,
          emitida_em: "2026-10-05T12:00:00Z",
          valor_total: 10,
          situacao: "recebida",
          emitente_cnpj: null,
        },
      ],
    });
    const [n] = await criarRepositorioDaExportacao(banco).notas(ESCRITORIO, null, 1000);
    expect(n).toMatchObject({
      resultadoDaAnalise: null,
      simulada: null,
      versaoDoMotor: null,
      cnpjEmitente: null,
      valorTotal: "10.00",
    });
  });
});
