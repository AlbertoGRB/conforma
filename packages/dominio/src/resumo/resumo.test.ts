import { describe, expect, it } from "vitest";
import { conferirEntrada, conferirSaida, preencher } from "../redacao/index.ts";
import {
  diaDeBrasilia,
  ehDiaUtil,
  escopoDoResumo,
  feriadoNacional,
  fatosParaIA,
  listaDoResumo,
  pascoa,
  resumoVazio,
  textoDoResumo,
  type FatosDoResumo,
} from "./index.ts";

const vazio: FatosDoResumo = {
  dia: "2026-12-03",
  pendenciasNovas: { bloqueia: 0, corrigir: 0, revisar: 0 },
  causas: [],
  notasFaltando: 0,
  clientesSemNota: 0,
  avisosQueFalharam: 0,
  conta: null,
};

const cheio: FatosDoResumo = {
  dia: "2026-12-14",
  pendenciasNovas: { bloqueia: 2, corrigir: 5, revisar: 0 },
  causas: [
    {
      causaId: "11111111-1111-4111-8111-111111111111",
      clienteId: "21111111-1111-4111-8111-111111111111",
      clienteNome: "Padaria Pão Quente",
      clienteRegime: "regular",
      codigo: "base_diferente",
      gravidade: "corrigir",
      notasAbertas: 6,
    },
    {
      causaId: "31111111-1111-4111-8111-111111111111",
      clienteId: "41111111-1111-4111-8111-111111111111",
      clienteNome: "Oficina Rio Claro",
      clienteRegime: "regular",
      codigo: "grupo_ibscbs_ausente",
      gravidade: "bloqueia",
      notasAbertas: 1,
    },
  ],
  notasFaltando: 3,
  clientesSemNota: 2,
  avisosQueFalharam: 1,
  conta: { lotesEmQuarentena: 4, situacao: "teste", diasRestantes: 5 },
};

describe("calendário", () => {
  it("calcula a Páscoa", () => {
    expect(pascoa(2026)).toBe("2026-04-05");
    expect(pascoa(2027)).toBe("2027-03-28");
    expect(pascoa(2028)).toBe("2028-04-16");
  });

  it.each([
    ["2026-01-01", "Confraternização Universal"],
    ["2026-04-03", "Sexta-feira Santa"],
    ["2027-03-26", "Sexta-feira Santa"],
    ["2026-04-21", "Tiradentes"],
    ["2026-05-01", "Dia do Trabalho"],
    ["2026-09-07", "Independência"],
    ["2026-10-12", "Nossa Senhora Aparecida"],
    ["2026-11-02", "Finados"],
    ["2026-11-15", "Proclamação da República"],
    ["2026-11-20", "Consciência Negra"],
    ["2026-12-25", "Natal"],
  ])("%s é feriado nacional (%s)", (dia, nome) => {
    expect(feriadoNacional(dia)).toBe(nome);
  });

  it("dia comum não é feriado, e Carnaval não conta", () => {
    expect(feriadoNacional("2026-12-03")).toBeNull();
    expect(feriadoNacional("2026-02-17")).toBeNull();
  });

  it("sábado, domingo e feriado não são dia útil; os outros são", () => {
    expect(ehDiaUtil("2026-12-05")).toBe(false); // sábado
    expect(ehDiaUtil("2026-12-06")).toBe(false); // domingo
    expect(ehDiaUtil("2026-11-20")).toBe(false); // sexta, Consciência Negra
    expect(ehDiaUtil("2026-04-03")).toBe(false); // Sexta-feira Santa
    expect(ehDiaUtil("2026-12-03")).toBe(true);
    expect(ehDiaUtil("2026-12-04")).toBe(true);
  });

  it("o dia é o de Brasília, que está três horas atrás de UTC", () => {
    expect(diaDeBrasilia(new Date("2026-12-03T10:30:00Z"))).toBe("2026-12-03");
    expect(diaDeBrasilia(new Date("2026-12-04T02:59:00Z"))).toBe("2026-12-03");
    expect(diaDeBrasilia(new Date("2026-12-04T03:00:00Z"))).toBe("2026-12-04");
  });
});

describe("quem recebe o quê", () => {
  it("o dono vê também os clientes sem responsável e os itens de conta; os outros não", () => {
    expect(escopoDoResumo("dono")).toEqual({ semResponsavel: true, itensDeConta: true });
    expect(escopoDoResumo("analista")).toEqual({ semResponsavel: false, itensDeConta: false });
    expect(escopoDoResumo("leitura")).toEqual({ semResponsavel: false, itensDeConta: false });
  });
});

describe("resumo vazio", () => {
  it("sem nada novo o resumo é vazio e não deve sair", () => {
    expect(resumoVazio(vazio)).toBe(true);
  });

  it("qualquer item o torna cheio", () => {
    expect(resumoVazio({ ...vazio, notasFaltando: 1 })).toBe(false);
    expect(resumoVazio({ ...vazio, avisosQueFalharam: 1 })).toBe(false);
    expect(
      resumoVazio({ ...vazio, pendenciasNovas: { bloqueia: 0, corrigir: 0, revisar: 1 } }),
    ).toBe(false);
    expect(
      resumoVazio({
        ...vazio,
        conta: { lotesEmQuarentena: 1, situacao: "ativa", diasRestantes: null },
      }),
    ).toBe(false);
  });

  it("teste longe de acabar não conta como novidade, o de poucos dias sim", () => {
    const conta = (diasRestantes: number) => ({
      ...vazio,
      conta: { lotesEmQuarentena: 0, situacao: "teste" as const, diasRestantes },
    });
    expect(resumoVazio(conta(10))).toBe(true);
    expect(resumoVazio(conta(7))).toBe(false);
    expect(resumoVazio(conta(0))).toBe(false);
  });

  it("conta atrasada sempre pede atenção", () => {
    expect(
      resumoVazio({
        ...vazio,
        conta: { lotesEmQuarentena: 0, situacao: "atrasada", diasRestantes: 3 },
      }),
    ).toBe(false);
  });

  it("cliente sem nota só entra a partir do dia 10", () => {
    expect(resumoVazio({ ...vazio, dia: "2026-12-09", clientesSemNota: 4 })).toBe(true);
    expect(resumoVazio({ ...vazio, dia: "2026-12-10", clientesSemNota: 4 })).toBe(false);
  });
});

describe("fatos para a IA", () => {
  it("o pedido leva só marcadores: nem razão social, nem número, nem identificador", () => {
    const { pedido, valores } = fatosParaIA(cheio);
    const corpo = JSON.stringify(pedido);
    expect(pedido.tipo).toBe("resumo_manha");
    expect(corpo).not.toContain("Padaria");
    expect(corpo).not.toContain("Oficina");
    expect(corpo.replace(/\{[^}]*\}/g, "")).not.toMatch(/\d/);
    expect(corpo).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}/);
    expect(conferirEntrada(pedido, ["Padaria Pão Quente", "Oficina Rio Claro"])).toEqual({
      ok: true,
    });
    for (const fato of pedido.fatos) {
      for (const marcador of fato.marcadores) expect(valores[marcador], marcador).toBeDefined();
    }
  });

  it("o texto de reserva sai com os números e nomes de verdade", () => {
    const { pedido, valores } = fatosParaIA(cheio);
    const reserva = preencher(
      [pedido.fatos.map((f) => `${f.titulo}: ${f.orientacao}`).join("\n")].join(""),
      valores,
    );
    expect(reserva).toContain("2");
    expect(reserva).toContain("Padaria Pão Quente");
    expect(reserva).not.toMatch(/[{}]/);
  });

  it("um texto da IA só com marcadores do pedido passa pela guarda de saída", () => {
    const { pedido } = fatosParaIA(cheio);
    const permitidos = [...new Set(pedido.fatos.flatMap((f) => f.marcadores))];
    const texto = `Bom dia. Entraram pendências que bloqueiam: ${permitidos[0]}. Um ajuste em ${permitidos.find((m) => m.startsWith("{cliente_"))} resolve várias notas.`;
    expect(conferirSaida(texto, permitidos, pedido.obrigatorios)).toEqual({ ok: true });
  });

  it("não leva fato de seção vazia", () => {
    const { pedido } = fatosParaIA({ ...vazio, notasFaltando: 3 });
    expect(pedido.fatos).toHaveLength(1);
    expect(pedido.fatos[0]?.marcadores).toEqual(["{notas_faltando}"]);
  });

  it("o pedido para a IA tem no máximo três causas", () => {
    const causas = Array.from({ length: 6 }, (_, i) => ({
      ...cheio.causas[0]!,
      causaId: `c${i}`,
      clienteNome: `Cliente ${i}`,
    }));
    const { pedido } = fatosParaIA({ ...cheio, causas });
    expect(pedido.fatos.filter((f) => f.codigo === "RESUMO_CAUSA")).toHaveLength(3);
  });
});

describe("a lista com os links", () => {
  it("segue a gravidade e cita o ajuste que mais resolve, com o link da fila certa", () => {
    const lista = listaDoResumo(cheio);
    expect(lista.map((i) => i.rotulo)).toEqual([
      "Pendências novas: 2 bloqueiam, 5 para corrigir",
      "Oficina Rio Claro: 1 ajuste resolve 1 nota (Grupo IBS/CBS ausente)",
      "Padaria Pão Quente: 1 ajuste resolve 6 notas (Base de cálculo diferente)",
      "Notas faltando: 3",
      "Clientes sem nota no mês: 2",
      "Avisos ao cliente que falharam ontem: 1",
      "Lotes na quarentena: 4",
      "Teste grátis: faltam 5 dias",
    ]);
    expect(lista[0]?.href).toBe("/pendencias?responsavel=eu");
    expect(listaDoResumo(cheio, "dono")[0]?.href).toBe("/pendencias");
    expect(lista[1]?.href).toBe(
      "/pendencias?clienteId=41111111-1111-4111-8111-111111111111&codigo=grupo_ibscbs_ausente",
    );
    expect(lista[3]?.href).toBe("/pendencias?aba=faltando");
    expect(lista[6]?.href).toBe("/configuracoes/conexoes/quarentena");
    expect(lista[7]?.href).toBe("/configuracoes/plano");
  });

  it("a lista nunca leva CNPJ, CPF nem chave de acesso", () => {
    const corpo = listaDoResumo(cheio)
      .map((i) => i.rotulo)
      .join(" ");
    expect(corpo).not.toMatch(/\d{11,}/);
  });

  it("vazio, lista vazia", () => {
    expect(listaDoResumo(vazio)).toEqual([]);
  });

  it("cobrança atrasada fala em atraso", () => {
    const lista = listaDoResumo({
      ...vazio,
      conta: { lotesEmQuarentena: 0, situacao: "atrasada", diasRestantes: 3 },
    });
    expect(lista.map((i) => i.rotulo)).toEqual(["Cobrança em atraso: a conta suspende em 3 dias"]);
  });
});

describe("cliente cujo nome é de uma pessoa", () => {
  const comPessoa: FatosDoResumo = {
    ...cheio,
    causas: [
      { ...cheio.causas[0]!, clienteNome: "JOSE FICTICIO 52998224725", clienteRegime: "simples" },
      { ...cheio.causas[1]!, clienteNome: "MARIA FICTICIA", clienteRegime: "mei" },
    ],
  };

  it("MEI e razão social com CPF no fim saem como Cliente MEI na lista, com o link do cliente", () => {
    const lista = listaDoResumo(comPessoa);
    const corpo = lista.map((i) => i.rotulo).join(" ");
    expect(corpo).not.toContain("FICTICI");
    expect(corpo).not.toContain("52998224725");
    const doCliente = lista.filter((i) => i.href.includes("clienteId="));
    expect(doCliente).toHaveLength(2);
    for (const item of doCliente) expect(item.rotulo).toMatch(/^Cliente MEI: /);
  });

  it("o nome também não vai para o texto de reserva nem para os valores dos marcadores", () => {
    const { pedido, valores } = fatosParaIA(comPessoa);
    const tudo = JSON.stringify(valores);
    expect(tudo).not.toContain("FICTICI");
    expect(tudo).not.toContain("52998224725");
    const reserva = preencher(pedido.fatos.map((f) => f.orientacao).join(" "), valores);
    expect(reserva).toContain("Cliente MEI");
    expect(reserva).not.toContain("FICTICI");
  });

  it("sem regime definido, vale só o CPF no fim da razão social", () => {
    const semRegime: FatosDoResumo = {
      ...cheio,
      causas: [
        { ...cheio.causas[0]!, clienteNome: "JOSE FICTICIO 52998224725", clienteRegime: null },
        { ...cheio.causas[1]!, clienteRegime: null },
      ],
    };
    const corpo = listaDoResumo(semRegime)
      .map((i) => i.rotulo)
      .join(" ");
    expect(corpo).not.toContain("FICTICI");
    expect(corpo).toContain("Oficina Rio Claro");
  });

  it("empresa com razão social comum continua com o nome", () => {
    expect(
      listaDoResumo(cheio)
        .map((i) => i.rotulo)
        .join(" "),
    ).toContain("Padaria Pão Quente");
  });
});

describe("o texto final", () => {
  const lista = listaDoResumo(cheio);

  it("o texto da IA vem primeiro e a lista do sistema vem depois, com o endereço completo", () => {
    const texto = textoDoResumo({
      textoDaIa: "Bom dia, equipe!",
      lista,
      enderecoBase: "https://conforma.exemplo",
      linkDeDescadastro: null,
    });
    expect(texto.startsWith("Bom dia, equipe!\n\n")).toBe(true);
    expect(texto).toContain("- Notas faltando: 3 https://conforma.exemplo/pendencias?aba=faltando");
    expect(texto).not.toContain("não quero mais receber");
  });

  it("com o descadastro, o e-mail traz o link no fim", () => {
    const texto = textoDoResumo({
      textoDaIa: "Bom dia.",
      lista,
      enderecoBase: "https://conforma.exemplo",
      linkDeDescadastro: "https://conforma.exemplo/descadastro?token=abc",
    });
    expect(
      texto.endsWith(
        "Não quero mais receber este e-mail: https://conforma.exemplo/descadastro?token=abc",
      ),
    ).toBe(true);
  });

  it("endereço base com barra no fim não duplica a barra", () => {
    const texto = textoDoResumo({
      textoDaIa: "Oi",
      lista: lista.slice(0, 1),
      enderecoBase: "https://conforma.exemplo/",
      linkDeDescadastro: null,
    });
    expect(texto).not.toContain("exemplo//");
  });
});
