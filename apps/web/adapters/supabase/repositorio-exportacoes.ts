import {
  RecusaDaExportacao,
  type LinhaDaExportacao,
  type RepositorioDeExportacoes,
} from "@/server/exportacao/portas";
import type {
  MotivoDeFalhaDaExportacao,
  SituacaoDaExportacao,
} from "@/shared/contratos/v1-exportacao";
import { conferir } from "./erros-do-banco";
import { clienteDoServidor } from "./servidor";

const COLUNAS = "id, situacao, tamanho_bytes, erro, criado_em, pronta_em, expira_em";

type Bruta = {
  id: string;
  situacao: string;
  tamanho_bytes: number | null;
  erro: string | null;
  criado_em: string;
  pronta_em: string | null;
  expira_em: string | null;
};

function paraLinha(b: Bruta): LinhaDaExportacao {
  return {
    id: b.id,
    situacao: b.situacao as SituacaoDaExportacao,
    tamanhoBytes: b.tamanho_bytes,
    criadoEm: b.criado_em,
    prontaEm: b.pronta_em,
    expiraEm: b.expira_em,
    motivoFalha: b.erro as MotivoDeFalhaDaExportacao | null,
  };
}

type Resposta<T> = { data: T; error: { code?: string; message?: string } | null };

/** As funções do banco recusam por regra com `P0001` e um código fixo na mensagem (nunca dado). */
function conferirDaExportacao<T>(resposta: Resposta<T>): T {
  if (resposta.error?.code === "P0001") {
    throw new RecusaDaExportacao(resposta.error.message ?? "situacao_invalida");
  }
  return conferir(resposta);
}

/** Sempre com a sessão da pessoa: a RLS (só o dono lê) e as funções conferem o papel. */
export function criarRepositorioDeExportacoes(): RepositorioDeExportacoes {
  return {
    async pedir(escritorioId) {
      const banco = await clienteDoServidor();
      const linhas = conferirDaExportacao(
        await banco.rpc("pedir_exportacao", { p_escritorio: escritorioId }),
      );
      return (linhas ?? [])[0] ?? null;
    },

    async detalhe(id) {
      const banco = await clienteDoServidor();
      const linha = conferir(
        await banco.from("exportacao").select(COLUNAS).eq("id", id).maybeSingle(),
      );
      return linha ? paraLinha(linha as unknown as Bruta) : null;
    },

    async listar(limite) {
      const banco = await clienteDoServidor();
      const linhas = conferir(
        await banco
          .from("exportacao")
          .select(COLUNAS)
          .order("criado_em", { ascending: false })
          .limit(limite),
      ) as unknown as Bruta[];
      return linhas.map(paraLinha);
    },

    async caminhoParaBaixar(id) {
      const banco = await clienteDoServidor();
      return conferirDaExportacao(await banco.rpc("caminho_da_exportacao", { p_exportacao: id }));
    },
  };
}
