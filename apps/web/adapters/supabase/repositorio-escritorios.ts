import { DOCUMENTOS_DE_ACEITE } from "@/shared/contratos/v1";
import type { AceiteLinha, EscritorioLinha, RepositorioEscritorios } from "@/server/portas";
import { clienteAdmin } from "./admin";
import { conferir, conferirExistente } from "./erros-do-banco";
import { clienteDoServidor } from "./servidor";
import type { Database } from "./tipos-banco";

const BUCKET = "marcas";
const EXTENSOES = ["png", "jpg", "svg"];
const UMA_HORA = 3600;

type LinhaEscritorio = Database["public"]["Tables"]["escritorio"]["Row"];

const paraEscritorio = (l: LinhaEscritorio): EscritorioLinha => ({
  id: l.id,
  cnpj: l.cnpj,
  nome: l.nome,
  nomeFantasia: l.nome_fantasia,
  logoCaminho: l.logo_caminho,
  corMarca: l.cor_marca,
  emailContato: l.email_contato,
});

export function criarRepositorioEscritorios(): RepositorioEscritorios {
  return {
    async obter(id) {
      const banco = await clienteDoServidor();
      const linha = conferir(await banco.from("escritorio").select("*").eq("id", id).maybeSingle());
      return linha ? paraEscritorio(linha) : null;
    },

    async criar({ cnpj, nome, nomeExibicao }) {
      const banco = await clienteDoServidor();
      return conferirExistente(
        await banco.rpc("criar_escritorio", { cnpj, nome, nome_exibicao: nomeExibicao }),
      );
    },

    async atualizar(id, campos) {
      const banco = await clienteDoServidor();
      const mudanca: Database["public"]["Tables"]["escritorio"]["Update"] = {};
      if (campos.nome !== undefined) mudanca.nome = campos.nome;
      if (campos.nomeFantasia !== undefined) mudanca.nome_fantasia = campos.nomeFantasia;
      if (campos.corMarca !== undefined) mudanca.cor_marca = campos.corMarca;
      if (campos.emailContato !== undefined) mudanca.email_contato = campos.emailContato;
      if (campos.logoCaminho !== undefined) mudanca.logo_caminho = campos.logoCaminho;
      const linha = conferir(
        await banco.from("escritorio").update(mudanca).eq("id", id).select("*").maybeSingle(),
      );
      return linha ? paraEscritorio(linha) : null;
    },

    // O dono já foi conferido pela rota; o bucket é privado e a gravação passa pelo servidor.
    async gravarLogo(escritorioId, extensao, tipo, bytes) {
      const armazenamento = clienteAdmin().storage.from(BUCKET);
      const outras = EXTENSOES.filter((e) => e !== extensao).map(
        (e) => `${escritorioId}/logo.${e}`,
      );
      await armazenamento.remove(outras);
      const caminho = `${escritorioId}/logo.${extensao}`;
      const { error } = await armazenamento.upload(caminho, bytes, {
        contentType: tipo,
        upsert: true,
      });
      if (error) throw new Error("gravação do logo falhou");
      return caminho;
    },

    async urlAssinadaDoLogo(caminho) {
      const { data, error } = await clienteAdmin()
        .storage.from(BUCKET)
        .createSignedUrl(caminho, UMA_HORA);
      return error ? null : data.signedUrl;
    },

    async aceitesDoEscritorio(escritorioId) {
      const banco = await clienteDoServidor();
      // A política aceite_select deixa qualquer membro ler os aceites do escritório.
      const donos =
        conferir(
          await banco
            .from("membro")
            .select("usuario_id")
            .eq("escritorio_id", escritorioId)
            .eq("papel", "dono"),
        ) ?? [];
      if (donos.length === 0) return [];
      const linhas =
        conferir(
          await banco
            .from("aceite_termos")
            .select("documento, versao")
            .eq("escritorio_id", escritorioId)
            .in(
              "usuario_id",
              donos.map((d) => d.usuario_id),
            ),
        ) ?? [];
      // No banco o documento é texto com check; aqui volta para o tipo do contrato.
      return linhas.filter((l): l is AceiteLinha =>
        (DOCUMENTOS_DE_ACEITE as readonly string[]).includes(l.documento),
      );
    },

    async registrarAceites(escritorioId, usuarioId, itens) {
      if (itens.length === 0) return;
      const banco = await clienteDoServidor();
      conferir(
        await banco.from("aceite_termos").insert(
          itens.map((i) => ({
            escritorio_id: escritorioId,
            usuario_id: usuarioId,
            documento: i.documento,
            versao: i.versao,
          })),
        ),
      );
    },
  };
}
