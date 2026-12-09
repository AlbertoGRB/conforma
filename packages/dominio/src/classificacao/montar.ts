import type {
  DadosDoMotor,
  LinhaDeClassificacao,
  TabelasParaGravar,
  VersaoDoMotor,
} from "./tipos.ts";

/** O que identifica a versão das tabelas: se for igual à gravada, não há o que copiar. */
export function chaveDaVersao(v: Pick<VersaoDoMotor, "versaoApp" | "versaoDb" | "dataVersaoDb">) {
  return `${v.versaoApp}|${v.versaoDb}|${v.dataVersaoDb}`;
}

/** A referência normativa chega com `\n` escrito como texto, não como quebra de linha. */
function limparTexto(texto: string): string {
  return texto.replace(/\\n/g, " ").replace(/\s+/g, " ").trim();
}

function exigir<T>(lista: T[], nome: string): void {
  if (lista.length === 0) throw new Error(`Tabela de ${nome} vazia: nada foi trocado.`);
}

/**
 * Junta as respostas do motor nas linhas que o banco guarda. Lança em vez de devolver tabela
 * vazia ou incompleta: quem grava nunca troca o que existe por menos do que existe.
 */
export function montarTabelas(dados: DadosDoMotor): TabelasParaGravar {
  exigir(dados.classificacoes, "classificações");
  exigir(dados.ncms, "NCM");
  exigir(dados.nbs, "NBS");

  const situacaoDaClassificacao = new Map<string, { codigo: string; descricao: string }>();
  for (const s of dados.situacoes) {
    for (const codigo of s.classificacoes) {
      if (!situacaoDaClassificacao.has(codigo)) {
        situacaoDaClassificacao.set(codigo, { codigo: s.codigo, descricao: s.descricao });
      }
    }
  }

  const fundamentacaoPorClassificacao = new Map<string, LinhaDeClassificacao["fundamentacao"]>();
  for (const f of dados.fundamentacoes) {
    const lista = fundamentacaoPorClassificacao.get(f.codigoClassificacaoTributaria) ?? [];
    lista.push({
      texto: limparTexto(f.texto),
      textoCurto: limparTexto(f.textoCurto),
      referencia: limparTexto(f.referenciaNormativa),
    });
    fundamentacaoPorClassificacao.set(f.codigoClassificacaoTributaria, lista);
  }

  const totalDeNbs = new Set(dados.nbs.map((n) => n.codigo)).size;
  const vinculosNbs: TabelasParaGravar["vinculosNbs"] = [];

  const classificacoes = dados.classificacoes.map((c): LinhaDeClassificacao => {
    const situacao = situacaoDaClassificacao.get(c.codigo);
    if (!situacao) throw new Error(`Classificação ${c.codigo} sem CST: nada foi trocado.`);

    let todasNbs = false;
    if (c.nomenclatura.includes("NBS")) {
      const aplicaveis = [...new Set(dados.nbsPorClassificacao[c.codigo] ?? [])];
      if (aplicaveis.length >= totalDeNbs) todasNbs = true;
      else for (const nbs of aplicaveis) vinculosNbs.push({ classificacao: c.codigo, nbs });
    }

    return {
      codigo: c.codigo,
      cst: situacao.codigo,
      cstDescricao: situacao.descricao,
      descricao: c.descricao,
      tipoAliquota: c.tipoAliquota,
      nomenclatura: c.nomenclatura,
      tratamento: c.descricaoTratamentoTributario,
      reducaoCbs: c.percentualReducaoCbs,
      reducaoIbsUf: c.percentualReducaoIbsUf,
      reducaoIbsMun: c.percentualReducaoIbsMun,
      documentos: [...new Set(c.tiposDfe.map((d) => d.sigla))],
      atualizadaEm: c.dataAtualizacao,
      fundamentacao: fundamentacaoPorClassificacao.get(c.codigo) ?? [],
      todasNbs,
    };
  });

  return {
    versao: {
      chave: chaveDaVersao(dados.versao),
      versaoApp: dados.versao.versaoApp,
      versaoDb: dados.versao.versaoDb,
      dataVersaoDb: dados.versao.dataVersaoDb,
      descricaoVersaoDb: dados.versao.descricaoVersaoDb,
      dataReferencia: dados.dataReferencia,
    },
    classificacoes,
    ncms: dados.ncms.map((n) => ({ ncm: n.ncm, descricao: n.descricao })),
    nbs: dados.nbs.map((n) => ({ nbs: n.codigo, descricao: n.descricao })),
    vinculosNbs,
  };
}
